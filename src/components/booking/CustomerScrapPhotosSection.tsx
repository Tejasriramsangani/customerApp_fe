"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ImagePlus,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  authorizeCustomerPhotoUpload,
  captureScrapPhotoFromCamera,
  completeCustomerPhotoUpload,
  CustomerPhotoSelectionError,
  fetchCustomerPhotoObjectUrl,
  isNativeCapacitorRuntime,
  listCustomerPickupPhotos,
  optimizeScrapPhoto,
  pickScrapPhotosFromGallery,
  removeCustomerPickupPhoto,
  uploadAuthorizedCustomerPhoto,
  type CustomerPickupPhotoItem,
} from '../../lib/photo-upload';

type QueueStatus = 'preparing' | 'waiting' | 'uploading' | 'checking' | 'verified' | 'failed';

interface LocalUploadItem {
  localId: string;
  file: File;
  previewUrl: string;
  status: QueueStatus;
  progress: number;
  error?: string;
  idempotencyKey: string;
  replacesPhotoId?: string;
  authorizedPhotoId?: string;
}

interface CustomerScrapPhotosSectionProps {
  pickupId?: string | null;
  pickupStatus?: string | null;
  variant?: 'booking-success' | 'pickup-details';
  onCountChange?: (count: number) => void;
}

const MAX_CONCURRENT_UPLOADS = 2;

const STATUS_LABELS: Record<QueueStatus, string> = {
  preparing: 'Preparing photo…',
  waiting: 'Waiting…',
  uploading: 'Uploading…',
  checking: 'Adding photo…',
  verified: 'Photo added.',
  failed: 'Upload failed.',
};

export const CustomerScrapPhotosSection: React.FC<CustomerScrapPhotosSectionProps> = ({
  pickupId,
  pickupStatus,
  variant = 'pickup-details',
  onCountChange,
}) => {
  const [loading, setLoading] = useState(Boolean(pickupId));
  const [enabled, setEnabled] = useState(true);
  const [maxPhotos, setMaxPhotos] = useState(5);
  const [maxMb, setMaxMb] = useState(5);
  const [canManagePhotos, setCanManagePhotos] = useState(true);
  const [readOnlyReason, setReadOnlyReason] = useState<string | null>(null);
  const [verifiedPhotos, setVerifiedPhotos] = useState<CustomerPickupPhotoItem[]>([]);
  const [loadedPickupId, setLoadedPickupId] = useState<string | null>(null);
  const [mediaUrls, setMediaUrls] = useState<Record<string, string>>({});
  const [queue, setQueue] = useState<LocalUploadItem[]>([]);
  const [bannerError, setBannerError] = useState('');
  const [bannerStatus, setBannerStatus] = useState('');
  const [showSourceSheet, setShowSourceSheet] = useState(false);
  const [replaceTargetId, setReplaceTargetId] = useState<string | null>(null);
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);
  const [zoomed, setZoomed] = useState(false);
  const [cameraCaptureDraft, setCameraCaptureDraft] = useState<{ file: File; previewUrl: string } | null>(null);
  const [browserCameraStream, setBrowserCameraStream] = useState<MediaStream | null>(null);
  const browserVideoRef = useRef<HTMLVideoElement | null>(null);

  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const activeWorkersRef = useRef(0);
  const startedKeysRef = useRef<Set<string>>(new Set());
  const cancelledItemsRef = useRef<Set<string>>(new Set());
  const uploadControllersRef = useRef<Map<string, AbortController>>(new Map());
  const objectUrlsRef = useRef<string[]>([]);
  const mediaObjectUrlsRef = useRef<string[]>([]);
  const photoLoadGenerationRef = useRef(0);
  const mountedPickupRef = useRef<string | null | undefined>(pickupId);
  const touchStartXRef = useRef<number | null>(null);

  useEffect(() => () => {
    for (const controller of uploadControllersRef.current.values()) controller.abort();
  }, []);

  const cleanupLocalUrls = useCallback(() => {
    for (const u of objectUrlsRef.current) {
      try {
        URL.revokeObjectURL(u);
      } catch { /* ignore */ }
    }
    objectUrlsRef.current = [];
    mediaObjectUrlsRef.current = [];
  }, []);

  const loadPhotos = useCallback(async () => {
    if (!pickupId) {
      return;
    }
    const generation = ++photoLoadGenerationRef.current;
    const loadedUrls: Record<string, string> = {};
    try {
      const data = await listCustomerPickupPhotos(pickupId);
      if (mountedPickupRef.current !== pickupId || generation !== photoLoadGenerationRef.current) return;
      await Promise.all(
        (data.photos || []).map(async (p) => {
          const objUrl = await fetchCustomerPhotoObjectUrl(pickupId, p.photoId);
          if (objUrl) {
            loadedUrls[p.photoId] = objUrl;
          }
        }),
      );
      if (mountedPickupRef.current === pickupId && generation === photoLoadGenerationRef.current) {
        setEnabled(data.enabled);
        setBannerError('');
        setMaxPhotos(data.maxPhotos || 5);
        setMaxMb(data.maxMb || 5);
        setCanManagePhotos(data.canManagePhotos);
        setReadOnlyReason(data.readOnlyReason);
        setVerifiedPhotos(data.photos || []);
        setLoadedPickupId(pickupId);
        onCountChange?.((data.photos || []).length);
        for (const oldUrl of mediaObjectUrlsRef.current) URL.revokeObjectURL(oldUrl);
        objectUrlsRef.current = objectUrlsRef.current.filter((url) => !mediaObjectUrlsRef.current.includes(url));
        mediaObjectUrlsRef.current = Object.values(loadedUrls);
        objectUrlsRef.current.push(...mediaObjectUrlsRef.current);
        setMediaUrls(loadedUrls);
      } else {
        for (const staleUrl of Object.values(loadedUrls)) URL.revokeObjectURL(staleUrl);
      }
    } catch {
      for (const url of Object.values(loadedUrls)) URL.revokeObjectURL(url);
      if (mountedPickupRef.current === pickupId && generation === photoLoadGenerationRef.current) {
        for (const oldUrl of mediaObjectUrlsRef.current) URL.revokeObjectURL(oldUrl);
        objectUrlsRef.current = objectUrlsRef.current.filter((url) => !mediaObjectUrlsRef.current.includes(url));
        mediaObjectUrlsRef.current = [];
        setVerifiedPhotos([]);
        setMediaUrls({});
        setLoadedPickupId(pickupId);
        setCanManagePhotos(false);
        setBannerError('Could not load scrap photos. Please refresh before adding a photo.');
      }
    } finally {
      if (mountedPickupRef.current === pickupId && generation === photoLoadGenerationRef.current) {
        setLoading(false);
      }
    }
  }, [pickupId, onCountChange]);

  // Load authoritative verified photos from backend when pickupId/status changes
  useEffect(() => {
    photoLoadGenerationRef.current += 1;
    mountedPickupRef.current = pickupId;
    startedKeysRef.current.clear();
    cleanupLocalUrls();
    const timer = window.setTimeout(() => {
      void loadPhotos();
    }, 0);
    return () => {
      window.clearTimeout(timer);
      cleanupLocalUrls();
    };
  }, [pickupId, pickupStatus, loadPhotos, cleanupLocalUrls]);

  const inFlightNewCount = useMemo(
    () => queue.filter((q) => !q.replacesPhotoId && ['preparing', 'waiting', 'uploading', 'checking'].includes(q.status)).length,
    [queue],
  );
  const remainingSlots = Math.max(0, maxPhotos - verifiedPhotos.length - inFlightNewCount);

  const runSingleUpload = useCallback(
    async (item: LocalUploadItem) => {
      if (!pickupId) return;
      const controller = new AbortController();
      uploadControllersRef.current.set(item.localId, controller);
      const updateItem = (patch: Partial<LocalUploadItem>) => {
        setQueue((prev) => prev.map((q) => (q.localId === item.localId ? { ...q, ...patch } : q)));
      };

      try {
        updateItem({ status: 'preparing', progress: 0, error: undefined });
        const optimizedBlob = await optimizeScrapPhoto(item.file, maxMb);

        if (mountedPickupRef.current !== pickupId || cancelledItemsRef.current.has(item.localId)) return;
        updateItem({ status: 'uploading', progress: 5 });

        const auth = await authorizeCustomerPhotoUpload(pickupId, item.idempotencyKey, item.replacesPhotoId);
        if (mountedPickupRef.current !== pickupId || cancelledItemsRef.current.has(item.localId)) return;
        updateItem({ authorizedPhotoId: auth.photoId });

        await uploadAuthorizedCustomerPhoto(auth, optimizedBlob, (pct) => {
          updateItem({ progress: Math.max(5, Math.min(99, pct)) });
        }, controller.signal);

        if (mountedPickupRef.current !== pickupId || cancelledItemsRef.current.has(item.localId)) return;
        updateItem({ status: 'checking', progress: 100 });

        await completeCustomerPhotoUpload(pickupId, auth.photoId);
        if (mountedPickupRef.current !== pickupId) return;

        updateItem({ status: 'verified', progress: 100 });
        setBannerStatus('Photo added.');
        setQueue((prev) => prev.filter((q) => q.localId !== item.localId));
        await loadPhotos();
      } catch (err: unknown) {
        if (mountedPickupRef.current !== pickupId || cancelledItemsRef.current.has(item.localId)) return;
        updateItem({
          status: 'failed',
          error: err instanceof Error ? err.message : 'Couldn\'t upload this photo. Please try again.',
        });
      } finally {
        uploadControllersRef.current.delete(item.localId);
        cancelledItemsRef.current.delete(item.localId);
      }
    },
    [pickupId, maxMb, loadPhotos],
  );

  // Process waiting queue items up to MAX_CONCURRENT_UPLOADS
  useEffect(() => {
    const waiting = queue.filter((q) => q.status === 'waiting' && !startedKeysRef.current.has(q.idempotencyKey));
    if (!waiting.length || activeWorkersRef.current >= MAX_CONCURRENT_UPLOADS) return;

    const available = MAX_CONCURRENT_UPLOADS - activeWorkersRef.current;
    for (const nextItem of waiting.slice(0, available)) {
      startedKeysRef.current.add(nextItem.idempotencyKey);
      activeWorkersRef.current += 1;
      void runSingleUpload(nextItem).finally(() => {
        activeWorkersRef.current = Math.max(0, activeWorkersRef.current - 1);
      });
    }
  }, [queue, runSingleUpload]);

  const enqueueFiles = useCallback(
    (files: File[], targetReplaceId?: string | null) => {
      if (!pickupId || !canManagePhotos || !files.length) return;
      setBannerError('');
      setBannerStatus('');

      const list = targetReplaceId ? files.slice(0, 1) : files.slice(0, remainingSlots);
      if (!targetReplaceId && files.length > list.length) {
        setBannerError(`You can add up to ${maxPhotos} photos for this pickup.`);
      }
      if (!list.length) return;

      const items: LocalUploadItem[] = list.map((file) => {
        const previewUrl = URL.createObjectURL(file);
        objectUrlsRef.current.push(previewUrl);
        return {
          localId: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          file,
          previewUrl,
          status: 'waiting',
          progress: 0,
          idempotencyKey: `cphoto-${pickupId}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
          ...(targetReplaceId ? { replacesPhotoId: targetReplaceId } : {}),
        };
      });

      setReplaceTargetId(null);
      setQueue((prev) => [...prev, ...items]);
    },
    [pickupId, canManagePhotos, remainingSlots, maxPhotos],
  );

  useEffect(() => {
    if (browserVideoRef.current && browserCameraStream) {
      browserVideoRef.current.srcObject = browserCameraStream;
    }
    return () => {
      browserCameraStream?.getTracks().forEach((t) => t.stop());
    };
  }, [browserCameraStream]);

  const stopBrowserCamera = () => {
    setBrowserCameraStream((prev) => {
      prev?.getTracks().forEach((t) => t.stop());
      return null;
    });
  };

  const captureFromBrowserVideo = () => {
    const video = browserVideoRef.current;
    if (!video) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          setBannerError('Could not capture photo from camera. Please try again.');
          return;
        }
        const file = new File([blob], `scrap-camera-${Date.now()}.jpg`, { type: 'image/jpeg' });
        const previewUrl = URL.createObjectURL(file);
        objectUrlsRef.current.push(previewUrl);
        stopBrowserCamera();
        setCameraCaptureDraft({ file, previewUrl });
      },
      'image/jpeg',
      0.92,
    );
  };

  const handleCameraAction = async () => {
    setShowSourceSheet(false);
    setBannerError('');
    if (!isNativeCapacitorRuntime()) {
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setBannerError('Camera is not supported in this browser. Please use a device with camera access or choose from gallery.');
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });
        setBrowserCameraStream(stream);
      } catch {
        setBannerError('Camera access was denied or is unavailable. Please allow camera permission or choose from gallery.');
      }
      return;
    }
    try {
      const captured = await captureScrapPhotoFromCamera();
      const previewUrl = URL.createObjectURL(captured);
      objectUrlsRef.current.push(previewUrl);
      setCameraCaptureDraft({ file: captured, previewUrl });
    } catch (err: unknown) {
      if (err instanceof CustomerPhotoSelectionError && err.code === 'CANCELLED') return;
      setBannerError(err instanceof Error ? err.message : 'Camera is unavailable right now. You can still choose from gallery.');
    }
  };

  const handleGalleryAction = async () => {
    setShowSourceSheet(false);
    setBannerError('');
    if (!isNativeCapacitorRuntime()) {
      galleryInputRef.current?.click();
      return;
    }
    try {
      const limit = replaceTargetId ? 1 : Math.max(1, remainingSlots);
      const picked = await pickScrapPhotosFromGallery(limit);
      if (picked.length) enqueueFiles(picked, replaceTargetId);
    } catch (err: unknown) {
      if (err instanceof CustomerPhotoSelectionError && err.code === 'CANCELLED') return;
      setBannerError(err instanceof Error ? err.message : 'Could not open photo gallery right now.');
    }
  };

  const handleRetryItem = useCallback((item: LocalUploadItem) => {
    const freshKey = `cphoto-${pickupId}-${crypto.randomUUID()}`;
    startedKeysRef.current.delete(item.idempotencyKey);
    setQueue((prev) =>
      prev.map((q) =>
        q.localId === item.localId
          ? { ...q, status: 'waiting', progress: 0, error: undefined, idempotencyKey: freshKey }
          : q,
      ),
    );
  }, [pickupId]);

  const cancelQueuedUpload = useCallback((item: LocalUploadItem) => {
    cancelledItemsRef.current.add(item.localId);
    uploadControllersRef.current.get(item.localId)?.abort();
    if (!startedKeysRef.current.has(item.idempotencyKey)) cancelledItemsRef.current.delete(item.localId);
    setQueue((prev) => prev.filter((queued) => queued.localId !== item.localId));
    URL.revokeObjectURL(item.previewUrl);
    objectUrlsRef.current = objectUrlsRef.current.filter((url) => url !== item.previewUrl);
  }, []);

  const handleConfirmRemove = async () => {
    if (!pickupId || !confirmRemoveId || removingId) return;
    setRemovingId(confirmRemoveId);
    setBannerError('');
    try {
      await removeCustomerPickupPhoto(pickupId, confirmRemoveId);
      setConfirmRemoveId(null);
      setPreviewIndex(null);
      setBannerStatus('Photo removed.');
      await loadPhotos();
    } catch (err: unknown) {
      setBannerError(err instanceof Error ? err.message : 'Could not remove photo. Please try again.');
    } finally {
      setRemovingId(null);
    }
  };

  if (!pickupId || (loadedPickupId === pickupId && !loading && !enabled && verifiedPhotos.length === 0)) {
    return null;
  }

  if (loadedPickupId !== pickupId) {
    return <section aria-label="Customer scrap photos" className="w-full rounded-2xl border border-slate-200 bg-[#FEFEFE] p-4 text-xs text-slate-500">Loading scrap photos…</section>;
  }

  const hasPhotosOrQueue = verifiedPhotos.length > 0 || queue.length > 0;
  const headingText = variant === 'booking-success' || !hasPhotosOrQueue ? 'Add Scrap Images' : 'Scrap Images';
  const activePreview = previewIndex !== null ? verifiedPhotos[previewIndex] : null;

  return (
    <section
      aria-label="Customer scrap photos"
      className="w-full rounded-2xl border border-slate-200/90 bg-[#FEFEFE] p-4 shadow-2xs space-y-3"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-[#1B5E3A]/10 text-[#1B5E3A] flex items-center justify-center shrink-0">
            <Camera className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-sm font-bold text-slate-900 tracking-tight">{headingText}</h3>
              {canManagePhotos && (
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-500">
                  Optional
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-500 leading-relaxed mt-0.5">
              Share photos of your scrap to help our team identify materials and prepare for your pickup.
            </p>
          </div>
        </div>

        {hasPhotosOrQueue && (
          <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-[#1B5E3A]/10 text-[#1B5E3A] shrink-0">
            {verifiedPhotos.length}/{maxPhotos}
          </span>
        )}
      </div>

      {/* Loading skeleton */}
      {loading && (
        <div className="flex gap-2.5" aria-label="Loading scrap photos">
          <div className="w-20 h-20 rounded-xl bg-slate-100 animate-pulse" />
          <div className="w-20 h-20 rounded-xl bg-slate-100 animate-pulse" />
        </div>
      )}

      {/* Compact Empty State */}
      {!loading && !hasPhotosOrQueue && (
        <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-3.5 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-700">
              {canManagePhotos ? `Up to ${maxPhotos} photos` : 'No photos added'}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {canManagePhotos ? 'Helpful for bulky or mixed scrap, never required.' : readOnlyReason}
            </p>
          </div>
          {canManagePhotos && (
            <button
              type="button"
              onClick={() => {
                setReplaceTargetId(null);
                setShowSourceSheet(true);
              }}
              className="shrink-0 min-h-[40px] px-3.5 py-2 rounded-xl bg-[#1B5E3A] hover:bg-[#154b2e] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer active:scale-[0.98] transition focus-visible:outline-2 focus-visible:outline-[#1B5E3A]"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Photos</span>
            </button>
          )}
        </div>
      )}

      {/* Populated Gallery */}
      {!loading && hasPhotosOrQueue && (
        <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
          {verifiedPhotos.map((photo, index) => {
            const imgSrc = mediaUrls[photo.photoId];
            return (
              <div
                key={photo.photoId}
                className="relative aspect-square rounded-xl overflow-hidden border border-[#1B5E3A]/30 bg-slate-100 group"
              >
                <button
                  type="button"
                  onClick={() => {
                    setZoomed(false);
                    setPreviewIndex(index);
                  }}
                  aria-label={`Preview scrap photo ${index + 1}`}
                  className="w-full h-full block cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1B5E3A]"
                >
                  {imgSrc ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img src={imgSrc} alt={`Scrap photo ${index + 1}`} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-slate-400">
                      <Loader2 className="w-4 h-4 animate-spin" />
                    </div>
                  )}
                </button>

                <span
                  className="absolute bottom-1.5 left-1.5 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-[#1B5E3A]/90 text-white text-[9px] font-bold"
                  aria-label="Photo added"
                >
                  <CheckCircle2 className="w-2.5 h-2.5" />
                  <span>Added</span>
                </span>

                {canManagePhotos && (
                  <div className="absolute top-1.5 right-1.5 flex items-center gap-1">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setReplaceTargetId(photo.photoId);
                        setShowSourceSheet(true);
                      }}
                      aria-label={`Replace scrap photo ${index + 1}`}
                      className="w-6 h-6 rounded-full bg-slate-900/75 hover:bg-slate-900 text-white flex items-center justify-center cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setConfirmRemoveId(photo.photoId);
                      }}
                      aria-label={`Remove scrap photo ${index + 1}`}
                      className="w-6 h-6 rounded-full bg-slate-900/75 hover:bg-rose-600 text-white flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                )}
              </div>
            );
          })}

          {queue.map((item) => (
            <div
              key={item.localId}
              className={`relative aspect-square rounded-xl overflow-hidden border ${
                item.status === 'failed' ? 'border-rose-300 bg-rose-50' : 'border-slate-200 bg-slate-100'
              }`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={item.previewUrl} alt="Uploading scrap photo" className="w-full h-full object-cover opacity-75" />
              <div className="absolute inset-0 bg-slate-950/45 flex flex-col items-center justify-center p-1.5 text-center text-white">
                {item.status === 'failed' ? (
                  <>
                    <AlertCircle className="w-4 h-4 text-rose-300 mb-0.5" />
                    <span className="text-[10px] font-bold leading-tight">Upload failed</span>
                    <div className="mt-1 flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleRetryItem(item)}
                        className="px-2 py-0.5 rounded-full bg-[#FFC615] text-slate-950 text-[10px] font-bold flex items-center gap-0.5 cursor-pointer"
                      >
                        <RotateCcw className="w-2.5 h-2.5" />
                        <span>Retry</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setQueue((prev) => prev.filter((q) => q.localId !== item.localId))}
                        aria-label="Dismiss failed upload"
                        className="w-5 h-5 rounded-full bg-white/20 text-white flex items-center justify-center cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin mb-1" />
                    <span className="text-[10px] font-semibold leading-tight">{STATUS_LABELS[item.status]}</span>
                    {item.status === 'uploading' && (
                      <span className="text-[10px] font-bold mt-0.5">{item.progress}%</span>
                    )}
                    {item.status !== 'checking' && <button type="button" onClick={() => cancelQueuedUpload(item)} className="mt-1 rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-semibold text-white" aria-label="Cancel photo upload">Cancel</button>}
                  </>
                )}
              </div>
            </div>
          ))}

          {canManagePhotos && remainingSlots > 0 && (
            <button
              type="button"
              onClick={() => {
                setReplaceTargetId(null);
                setShowSourceSheet(true);
              }}
              aria-label="Add Photos"
              className="aspect-square rounded-xl border-2 border-dashed border-slate-300 hover:border-[#1B5E3A] text-slate-500 hover:text-[#1B5E3A] bg-slate-50/50 flex flex-col items-center justify-center gap-1 cursor-pointer transition"
            >
              <Plus className="w-5 h-5" />
              <span className="text-[11px] font-bold">Add Photos</span>
            </button>
          )}
        </div>
      )}

      {!canManagePhotos && readOnlyReason && (
        <p className="text-[11px] text-slate-500 font-medium">{readOnlyReason}</p>
      )}

      {bannerStatus && (
        <p className="text-[11px] font-semibold text-[#1B5E3A]" role="status">
          {bannerStatus}
        </p>
      )}
      {bannerError && (
        <p className="text-[11px] font-semibold text-rose-600" role="alert">
          {bannerError}
        </p>
      )}

      {/* Browser File Inputs */}
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          const files = e.target.files ? Array.from(e.target.files) : [];
          if (files.length) enqueueFiles(files, replaceTargetId);
          e.target.value = '';
        }}
      />
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*"
        multiple={!replaceTargetId}
        className="hidden"
        onChange={(e) => {
          const files = e.target.files ? Array.from(e.target.files) : [];
          if (files.length) enqueueFiles(files, replaceTargetId);
          e.target.value = '';
        }}
      />

      {/* Bottom Sheet: Photo Source Selection */}
      {showSourceSheet && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Select photo source"
        >
          <div className="w-full max-w-[430px] rounded-t-3xl sm:rounded-3xl bg-[#FEFEFE] p-5 pb-safe shadow-2xl space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-base font-bold text-slate-900">
                {replaceTargetId ? 'Replace Scrap Image' : 'Add Scrap Images'}
              </h4>
              <button
                type="button"
                onClick={() => {
                  setShowSourceSheet(false);
                  setReplaceTargetId(null);
                }}
                aria-label="Close"
                className="w-8 h-8 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-500">
              {replaceTargetId
                ? 'Your current photo stays saved until the new photo finishes uploading.'
                : 'Choose how you want to add photos of your scrap.'}
            </p>
            <div className="space-y-2 pt-1">
              <button
                type="button"
                onClick={() => void handleCameraAction()}
                className="w-full min-h-[48px] px-4 py-3 rounded-2xl bg-[#1B5E3A] hover:bg-[#154b2e] text-white font-bold text-sm flex items-center gap-3 cursor-pointer"
              >
                <Camera className="w-5 h-5 text-[#FFC615]" />
                <span>Take Photo</span>
              </button>
              <button
                type="button"
                onClick={() => void handleGalleryAction()}
                className="w-full min-h-[48px] px-4 py-3 rounded-2xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-900 font-bold text-sm flex items-center gap-3 cursor-pointer"
              >
                <ImagePlus className="w-5 h-5 text-[#1B5E3A]" />
                <span>Choose from Gallery</span>
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                setShowSourceSheet(false);
                setReplaceTargetId(null);
              }}
              className="w-full min-h-[44px] rounded-2xl text-xs font-bold text-slate-500 hover:bg-slate-100 cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Full-Screen Browser Camera Capture Overlay */}
      {browserCameraStream && (
        <div
          className="fixed inset-0 z-50 bg-[#161B18] text-[#FEFEFE] flex flex-col justify-between p-4 pb-safe"
          role="dialog"
          aria-modal="true"
          aria-label="Capture Scrap"
        >
          <div className="flex items-center justify-between pt-1">
            <button
              type="button"
              onClick={stopBrowserCamera}
              aria-label="Close camera"
              className="w-10 h-10 rounded-full bg-[#202B24] text-[#FEFEFE] flex items-center justify-center"
            >
              <X className="w-5 h-5" />
            </button>
            <h4 className="text-[16px] font-bold tracking-tight">Capture Scrap</h4>
            <div className="w-10 h-10" aria-hidden="true" />
          </div>

          <div className="relative flex-1 my-4 flex items-center justify-center overflow-hidden rounded-2xl bg-black">
            <video
              ref={browserVideoRef}
              autoPlay
              playsInline
              muted
              className="w-full h-full object-contain"
            />
            <div className="pointer-events-none absolute inset-6 flex flex-col items-center justify-between">
              <div className="w-full flex justify-between">
                <span className="w-7 h-7 border-t-2 border-l-2 border-[#FEFEFE] rounded-tl-lg" />
                <span className="w-7 h-7 border-t-2 border-r-2 border-[#FEFEFE] rounded-tr-lg" />
              </div>
              <p className="rounded-full bg-[#202B24]/80 px-3.5 py-1.5 text-xs font-medium text-[#FEFEFE]">
                Position your scrap within the frame.
              </p>
              <div className="w-full flex justify-between">
                <span className="w-7 h-7 border-b-2 border-l-2 border-[#FEFEFE] rounded-bl-lg" />
                <span className="w-7 h-7 border-b-2 border-r-2 border-[#FEFEFE] rounded-br-lg" />
              </div>
            </div>
          </div>

          <div className="flex justify-center pb-3">
            <button
              type="button"
              onClick={captureFromBrowserVideo}
              aria-label="Capture photo"
              className="w-16 h-16 rounded-full bg-[#FEFEFE] border-4 border-[#202B24] flex items-center justify-center shadow-lg active:scale-95 transition-transform"
            >
              <span className="w-12 h-12 rounded-full border-2 border-[#161B18]" />
            </button>
          </div>
        </div>
      )}

      {/* Full-Screen Review Photo Confirmation Overlay */}
      {cameraCaptureDraft && (
        <div
          className="fixed inset-0 z-50 bg-[#161B18] text-[#FEFEFE] flex flex-col justify-between p-4 pb-safe"
          role="dialog"
          aria-modal="true"
          aria-label="Review Photo"
        >
          <div className="flex items-center justify-between pt-1">
            <button
              type="button"
              onClick={() => setCameraCaptureDraft(null)}
              aria-label="Close review"
              className="w-10 h-10 rounded-full bg-[#202B24] text-[#FEFEFE] flex items-center justify-center"
            >
              <X className="w-5 h-5" />
            </button>
            <h4 className="text-[16px] font-bold tracking-tight">Review Photo</h4>
            <div className="w-10 h-10" aria-hidden="true" />
          </div>

          <div className="flex-1 my-4 flex items-center justify-center overflow-hidden rounded-2xl bg-black">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={cameraCaptureDraft.previewUrl} alt="Captured scrap preview" className="max-h-full max-w-full object-contain" />
          </div>

          <div className="grid grid-cols-2 gap-3 pb-2">
            <button
              type="button"
              onClick={() => {
                setCameraCaptureDraft(null);
                void handleCameraAction();
              }}
              className="min-h-[46px] rounded-xl bg-[#202B24] text-[#FEFEFE] text-sm font-bold cursor-pointer"
            >
              Retake
            </button>
            <button
              type="button"
              onClick={() => {
                const chosen = cameraCaptureDraft.file;
                setCameraCaptureDraft(null);
                enqueueFiles([chosen], replaceTargetId);
              }}
              className="min-h-[46px] rounded-xl bg-[#1B5E3A] text-[#FEFEFE] text-sm font-bold cursor-pointer"
            >
              Use Photo
            </button>
          </div>
        </div>
      )}

      {/* Removal Confirmation Dialog */}
      {confirmRemoveId && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Remove photo confirmation"
        >
          <div className="w-full max-w-[360px] rounded-3xl bg-[#FEFEFE] p-5 shadow-2xl space-y-3">
            <h4 className="text-base font-bold text-slate-900">Remove this photo?</h4>
            <p className="text-xs text-slate-500 leading-relaxed">
              You can add another photo before your pickup is processed.
            </p>
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                disabled={!!removingId}
                onClick={() => setConfirmRemoveId(null)}
                className="min-h-[44px] rounded-xl border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!!removingId}
                onClick={() => void handleConfirmRemove()}
                className="min-h-[44px] rounded-xl bg-rose-600 text-white text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
              >
                {removingId ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                <span>Remove Photo</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Full-screen Photo Preview */}
      {activePreview && previewIndex !== null && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/95 flex flex-col justify-between p-4 pb-safe"
          role="dialog"
          aria-modal="true"
          aria-label="Scrap photo preview"
          onTouchStart={(e) => {
            touchStartXRef.current = e.touches[0]?.clientX ?? null;
          }}
          onTouchEnd={(e) => {
            if (touchStartXRef.current === null) return;
            const delta = (e.changedTouches[0]?.clientX ?? 0) - touchStartXRef.current;
            touchStartXRef.current = null;
            if (delta > 50 && previewIndex > 0) {
              setZoomed(false);
              setPreviewIndex(previewIndex - 1);
            } else if (delta < -50 && previewIndex < verifiedPhotos.length - 1) {
              setZoomed(false);
              setPreviewIndex(previewIndex + 1);
            }
          }}
        >
          <div className="flex items-center justify-between text-white">
            <span className="text-xs font-bold">
              Photo {previewIndex + 1} of {verifiedPhotos.length}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setZoomed((z) => !z)}
                aria-label={zoomed ? 'Zoom out' : 'Zoom in'}
                className="w-9 h-9 rounded-full bg-white/15 flex items-center justify-center cursor-pointer"
              >
                {zoomed ? <ZoomOut className="w-4 h-4" /> : <ZoomIn className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={() => setPreviewIndex(null)}
                aria-label="Close preview"
                className="w-9 h-9 rounded-full bg-white/15 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="relative flex-1 flex items-center justify-center overflow-hidden my-3">
            {previewIndex > 0 && (
              <button
                type="button"
                onClick={() => {
                  setZoomed(false);
                  setPreviewIndex(previewIndex - 1);
                }}
                aria-label="Previous photo"
                className="absolute left-1 z-10 w-9 h-9 rounded-full bg-black/50 text-white flex items-center justify-center cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
            )}

            {mediaUrls[activePreview.photoId] && (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={mediaUrls[activePreview.photoId]}
                alt={`Scrap photo ${previewIndex + 1}`}
                onClick={() => setZoomed((z) => !z)}
                className={`max-h-full max-w-full object-contain transition-transform duration-200 cursor-zoom-in ${
                  zoomed ? 'scale-150 cursor-zoom-out' : 'scale-100'
                }`}
              />
            )}

            {previewIndex < verifiedPhotos.length - 1 && (
              <button
                type="button"
                onClick={() => {
                  setZoomed(false);
                  setPreviewIndex(previewIndex + 1);
                }}
                aria-label="Next photo"
                className="absolute right-1 z-10 w-9 h-9 rounded-full bg-black/50 text-white flex items-center justify-center cursor-pointer"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            )}
          </div>

          {canManagePhotos && (
            <div className="grid grid-cols-2 gap-2.5 max-w-[400px] w-full mx-auto">
              <button
                type="button"
                onClick={() => {
                  setReplaceTargetId(activePreview.photoId);
                  setPreviewIndex(null);
                  setShowSourceSheet(true);
                }}
                className="min-h-[44px] rounded-xl bg-white/15 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Replace</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmRemoveId(activePreview.photoId);
                }}
                className="min-h-[44px] rounded-xl bg-rose-600 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                <span>Remove</span>
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
