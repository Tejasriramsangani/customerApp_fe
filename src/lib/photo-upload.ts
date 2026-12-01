import { apiClient, getApiErrorMessage } from './api-client';

export interface CustomerPickupPhotoItem {
  photoId: string;
  pickupId: string;
  mediaSource: 'CUSTOMER_UPLOAD';
  status: string;
  displayOrder: number;
  format?: string;
  bytes?: number;
  width?: number;
  height?: number;
  createdAt: string;
  uploadedAt: string | null;
  verifiedAt: string | null;
  replacesPhotoId?: string;
  mediaPath: string;
}

export interface CustomerPickupPhotosList {
  enabled: boolean;
  maxPhotos: number;
  maxMb: number;
  canManagePhotos: boolean;
  readOnlyReason: string | null;
  photos: CustomerPickupPhotoItem[];
}

export interface CustomerPhotoUploadAuthorization {
  photoId: string;
  uploadUrl: string;
  apiKey: string;
  timestamp: number;
  folder: string;
  publicId: string;
  assetId: string;
  allowedFormats: string;
  maxMb: number;
  maxBytes: number;
  signature: string;
  resourceType: 'image';
  deliveryType: 'authenticated';
  overwrite: false;
  authorizationExpiresAt: string;
}

export class CustomerPhotoSelectionError extends Error {
  constructor(
    readonly code: 'PERMISSION_DENIED' | 'PERMISSION_PERMANENTLY_DENIED' | 'CANCELLED' | 'UNAVAILABLE' | 'INVALID_FILE',
    message: string,
  ) {
    super(message);
    this.name = 'CustomerPhotoSelectionError';
  }
}

export const MAX_EDGE_PX = 1600;
export const JPEG_QUALITY = 0.82;
const REJECTED_MIME_TYPES = new Set(['image/svg+xml', 'application/pdf', 'text/plain', 'application/octet-stream']);
const ALLOWED_MIME_PREFIX = 'image/';

export function isNativeCapacitorRuntime(): boolean {
  if (typeof window === 'undefined') return false;
  const cap = (window as Window & { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  return cap?.isNativePlatform?.() ?? window.location?.protocol === 'capacitor:';
}

export function isSupportedImageFile(file: { type?: string; name?: string }): boolean {
  const mime = (file.type || '').toLowerCase();
  if (REJECTED_MIME_TYPES.has(mime) || mime.startsWith('video/') || mime.startsWith('audio/')) return false;
  if (mime.startsWith(ALLOWED_MIME_PREFIX)) return true;
  const ext = (file.name || '').split('.').pop()?.toLowerCase() || '';
  return ['jpg', 'jpeg', 'png', 'webp', 'heic', 'heif'].includes(ext);
}

/**
 * Optimizes an image client-side before upload:
 * - Decodes with EXIF orientation applied (`imageOrientation: 'from-image'`)
 * - Draws onto a clean canvas (strips EXIF/GPS metadata)
 * - Resizes longest edge to <= 1600px
 * - Encodes to JPEG (82%) when smaller or when converting non-JPEG formats
 */
export async function optimizeScrapPhoto(file: Blob & { name?: string }, maxMb: number): Promise<Blob> {
  if (!isSupportedImageFile(file)) {
    throw new CustomerPhotoSelectionError('INVALID_FILE', 'Please select a valid scrap photo (JPG, PNG, WebP or HEIC).');
  }

  let processed: Blob = file;
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const longest = Math.max(bitmap.width, bitmap.height, 1);
    const scale = Math.min(1, MAX_EDGE_PX / longest);
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(bitmap, 0, 0, width, height);
      bitmap.close?.();
      const encoded = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', JPEG_QUALITY));
      if (encoded && encoded.size > 0) {
        processed = encoded;
      }
    } else {
      bitmap.close?.();
    }
  } catch {
    if (file.type === 'image/svg+xml') {
      throw new CustomerPhotoSelectionError('INVALID_FILE', 'SVG files cannot be uploaded as scrap photos.');
    }
  }

  if (processed.size < 1) {
    throw new CustomerPhotoSelectionError('INVALID_FILE', 'This photo appears empty. Please choose another photo.');
  }
  if (processed.size > maxMb * 1024 * 1024) {
    throw new CustomerPhotoSelectionError('INVALID_FILE', `This photo is larger than ${maxMb} MB. Please choose a smaller photo.`);
  }
  return processed;
}

export async function captureScrapPhotoFromCamera(): Promise<File> {
  const { Camera, CameraResultType, CameraSource } = await import('@capacitor/camera');
  try {
    const perm = await Camera.checkPermissions();
    if (perm.camera !== 'granted') {
      const requested = await Camera.requestPermissions({ permissions: ['camera'] });
      if (requested.camera === 'denied') {
        throw new CustomerPhotoSelectionError('PERMISSION_DENIED', 'Allow camera access to take photos of your scrap.');
      }
      if (requested.camera !== 'granted') {
        throw new CustomerPhotoSelectionError('PERMISSION_PERMANENTLY_DENIED', 'Allow camera access in Settings to take photos of your scrap.');
      }
    }
    const photo = await Camera.getPhoto({
      source: CameraSource.Camera,
      resultType: CameraResultType.Uri,
      quality: 90,
      correctOrientation: true,
    });
    if (!photo.webPath) {
      throw new CustomerPhotoSelectionError('UNAVAILABLE', 'Could not read captured photo.');
    }
    const res = await fetch(photo.webPath);
    const blob = await res.blob();
    return new File([blob], `scrap-camera-${Date.now()}.${photo.format || 'jpg'}`, {
      type: blob.type || `image/${photo.format || 'jpeg'}`,
    });
  } catch (err: unknown) {
    if (err instanceof CustomerPhotoSelectionError) throw err;
    const msg = String(err instanceof Error ? err.message : err || '').toLowerCase();
    if (msg.includes('cancel')) {
      throw new CustomerPhotoSelectionError('CANCELLED', 'Camera capture cancelled.');
    }
    if (msg.includes('permission') || msg.includes('denied')) {
      throw new CustomerPhotoSelectionError('PERMISSION_DENIED', 'Allow camera access to take photos of your scrap.');
    }
    throw new CustomerPhotoSelectionError('UNAVAILABLE', 'Camera is unavailable right now. You can still choose from gallery.');
  }
}

export async function pickScrapPhotosFromGallery(limit: number): Promise<File[]> {
  const { Camera, CameraResultType, CameraSource } = await import('@capacitor/camera');
  try {
    if (typeof Camera.pickImages === 'function') {
      const result = await Camera.pickImages({ quality: 90, limit: Math.max(1, limit) });
      const files: File[] = [];
      for (const item of (result.photos || []).slice(0, limit)) {
        if (!item.webPath) continue;
        const res = await fetch(item.webPath);
        const blob = await res.blob();
        files.push(new File([blob], `scrap-gallery-${Date.now()}-${files.length}.${item.format || 'jpg'}`, {
          type: blob.type || `image/${item.format || 'jpeg'}`,
        }));
      }
      return files;
    }
    const single = await Camera.getPhoto({
      source: CameraSource.Photos,
      resultType: CameraResultType.Uri,
      quality: 90,
      correctOrientation: true,
    });
    if (!single.webPath) return [];
    const res = await fetch(single.webPath);
    const blob = await res.blob();
    return [new File([blob], `scrap-gallery-${Date.now()}.${single.format || 'jpg'}`, {
      type: blob.type || `image/${single.format || 'jpeg'}`,
    })];
  } catch (err: unknown) {
    const msg = String(err instanceof Error ? err.message : err || '').toLowerCase();
    if (msg.includes('cancel')) {
      throw new CustomerPhotoSelectionError('CANCELLED', 'Gallery selection cancelled.');
    }
    throw new CustomerPhotoSelectionError('UNAVAILABLE', 'Could not open photo gallery right now.');
  }
}

export async function listCustomerPickupPhotos(pickupId: string): Promise<CustomerPickupPhotosList> {
  const res = await apiClient.get<CustomerPickupPhotosList>(`/customer/pickups/${encodeURIComponent(pickupId)}/photos`);
  if (!res.success || !res.data) {
    throw new Error(getApiErrorMessage(res.error, 'Could not load scrap photos.'));
  }
  return res.data;
}

export async function authorizeCustomerPhotoUpload(
  pickupId: string,
  idempotencyKey: string,
  replacesPhotoId?: string,
): Promise<CustomerPhotoUploadAuthorization> {
  const res = await apiClient.post<CustomerPhotoUploadAuthorization>(
    `/customer/pickups/${encodeURIComponent(pickupId)}/photos/upload-authorization`,
    { idempotencyKey, ...(replacesPhotoId ? { replacesPhotoId } : {}) },
  );
  if (!res.success || !res.data) {
    throw new Error(getApiErrorMessage(res.error, 'Could not start photo upload right now.'));
  }
  return res.data;
}

export function uploadAuthorizedCustomerPhoto(
  authorization: CustomerPhotoUploadAuthorization,
  fileBlob: Blob,
  onProgress: (percent: number) => void,
  signal?: AbortSignal,
): Promise<void> {
  return new Promise((resolve, reject) => {
    if (fileBlob.size > authorization.maxBytes || fileBlob.size < 1) {
      reject(new Error(`Photo must be under ${authorization.maxMb} MB.`));
      return;
    }
    const form = new FormData();
    form.append('file', fileBlob, 'scrap.jpg');
    form.append('api_key', authorization.apiKey);
    form.append('timestamp', String(authorization.timestamp));
    form.append('folder', authorization.folder);
    form.append('public_id', authorization.publicId);
    form.append('type', authorization.deliveryType);
    form.append('overwrite', String(authorization.overwrite));
    form.append('allowed_formats', authorization.allowedFormats);
    form.append('signature', authorization.signature);

    const xhr = new XMLHttpRequest();
    const abortUpload = () => xhr.abort();
    if (signal?.aborted) {
      reject(new DOMException('Upload cancelled.', 'AbortError'));
      return;
    }
    signal?.addEventListener('abort', abortUpload, { once: true });
    const clearAbort = () => signal?.removeEventListener('abort', abortUpload);
    xhr.open('POST', authorization.uploadUrl);
    xhr.timeout = 30_000;
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        onProgress(Math.min(100, Math.round((event.loaded / event.total) * 100)));
      }
    };
    xhr.onload = () => {
      clearAbort();
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress(100);
        resolve();
        return;
      }
      let message = 'Couldn\'t upload this photo. Please try again.';
      try {
        const parsed = JSON.parse(xhr.responseText);
        if (parsed?.error?.message) message = String(parsed.error.message);
      } catch { /* ignore */ }
      reject(new Error(message));
    };
    xhr.onerror = () => { clearAbort(); reject(new Error('Couldn\'t upload this photo. Please try again.')); };
    xhr.ontimeout = () => { clearAbort(); reject(new Error('Upload timed out. Please try again.')); };
    xhr.onabort = () => { clearAbort(); reject(new DOMException('Upload cancelled.', 'AbortError')); };
    xhr.send(form);
  });
}

export async function completeCustomerPhotoUpload(pickupId: string, photoId: string): Promise<CustomerPickupPhotoItem> {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const res = await apiClient.post<{ photo?: CustomerPickupPhotoItem; status?: string; retryAfterSeconds?: number }>(
      `/customer/pickups/${encodeURIComponent(pickupId)}/photos/${encodeURIComponent(photoId)}/complete`,
      {},
    );
    if (!res.success || !res.data) {
      throw new Error(getApiErrorMessage(res.error, 'Couldn\'t upload this photo. Please try again.'));
    }
    if (res.data.photo) return res.data.photo;
    if (res.data.status === 'VERIFYING' || res.data.status === 'PENDING') {
      const waitMs = Math.min(3000, Math.max(500, (res.data.retryAfterSeconds ?? 1) * 1000));
      await new Promise((r) => setTimeout(r, waitMs));
      continue;
    }
    break;
  }
  throw new Error('Couldn\'t verify this photo right now. Please retry.');
}

export async function removeCustomerPickupPhoto(pickupId: string, photoId: string): Promise<void> {
  const res = await apiClient.delete(
    `/customer/pickups/${encodeURIComponent(pickupId)}/photos/${encodeURIComponent(photoId)}`,
  );
  if (!res.success) {
    throw new Error(getApiErrorMessage(res.error, 'Could not remove photo. Please try again.'));
  }
}

export async function fetchCustomerPhotoObjectUrl(pickupId: string, photoId: string): Promise<string | null> {
  const blob = await apiClient.getBlob(
    `/customer/pickups/${encodeURIComponent(pickupId)}/photos/${encodeURIComponent(photoId)}/media`,
  );
  return blob ? URL.createObjectURL(blob) : null;
}
