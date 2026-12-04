"use client";

import React, { useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { QRCodeSVG } from 'qrcode.react';
import { Loader2, QrCode, RefreshCw, X } from 'lucide-react';
import { Button, DialogSurface } from '../ui';
import { apiClient, getApiErrorMessage } from '../../lib/api-client';

interface PickupQrCardProps {
  pickupId: string;
  pickupCode: string;
  status: string;
  emphasized?: boolean;
  showTrigger?: boolean;
  onClose?: () => void;
}

export interface PickupQrCardHandle {
  open: () => void;
}

export const PickupQrCard = React.forwardRef<PickupQrCardHandle, PickupQrCardProps>(({
  pickupId,
  pickupCode,
  status,
  showTrigger = true,
  onClose,
}, ref) => {
  const [isOpen, setIsOpen] = useState(false);
  const [qrToken, setQrToken] = useState('');
  const [expiresAt, setExpiresAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const requestVersionRef = useRef(0);

  const canShow = ['ASSIGNED', 'ON_THE_WAY', 'ARRIVED'].includes(status);

  const close = useCallback(() => {
    requestVersionRef.current += 1;
    setIsOpen(false);
    setQrToken('');
    setExpiresAt(null);
    setLoading(false);
    setError('');
    onClose?.();
  }, [onClose]);

  const loadQr = useCallback(async () => {
    if (!pickupId || !canShow) return;
    const requestVersion = ++requestVersionRef.current;
    try {
      const res = await apiClient.getQr<{ qrToken?: string; token?: string; expiresAt?: string }>(pickupId);
      if (requestVersion !== requestVersionRef.current) return;
      if (res.success && res.data) {
        const token = res.data.qrToken || res.data.token || '';
        setQrToken(token);
        setExpiresAt(res.data.expiresAt ? String(res.data.expiresAt) : null);
        if (!token) setError('Pickup verification is temporarily unavailable.');
      } else {
        setQrToken('');
        setExpiresAt(null);
        setError(getApiErrorMessage(res.error, 'Could not load pickup QR.'));
      }
    } catch {
      if (requestVersion !== requestVersionRef.current) return;
      setQrToken('');
      setExpiresAt(null);
      setError('Could not load pickup QR.');
    } finally {
      if (requestVersion === requestVersionRef.current) setLoading(false);
    }
  }, [pickupId, canShow]);

  const open = useCallback(() => {
    setIsOpen(true);
    setLoading(true);
    setError('');
    void loadQr();
  }, [loadQr]);

  useImperativeHandle(ref, () => ({ open }), [open]);

  useEffect(() => () => { requestVersionRef.current += 1; }, [pickupId, canShow]);

  // Renew the pickup-bound token shortly before expiry while the overlay is visible.
  useEffect(() => {
    if (!isOpen || !expiresAt || !canShow) return;
    const ms = new Date(expiresAt).getTime() - Date.now() - 60_000;
    const timer = window.setTimeout(() => {
      setLoading(true);
      setError('');
      void loadQr();
    }, Math.max(1000, ms));
    return () => window.clearTimeout(timer);
  }, [isOpen, expiresAt, canShow, loadQr]);

  if (!canShow) return null;

  return (
    <>
      {showTrigger && (
        <section aria-label="Pickup verification" className="w-full rounded-2xl border border-[#DCE7DF] bg-[#EAF4EC] p-3.5 space-y-3">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-[#DCE7DF] bg-white text-[#1B5E3A]"><QrCode className="h-5 w-5" /></div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-[#202B24]">Pickup verification</h2>
              <p className="text-xs leading-snug text-[#5B7062]">Show this QR code to your pickup executive.</p>
            </div>
          </div>
          <Button type="button" onClick={open} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#1B5E3A] text-xs font-bold text-white">
            <QrCode className="h-4 w-4" /><span>Show QR code</span>
          </Button>
        </section>
      )}

      {isOpen && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/70 p-0 sm:items-center sm:p-4" role="presentation">
          <DialogSurface
            label="Pickup verification"
            onClose={close}
            className="customer-modal-panel w-full max-w-md space-y-4 rounded-t-3xl bg-white p-5 pb-safe text-center sm:rounded-3xl"
          >
            <div className="flex items-start justify-between gap-3 text-left">
              <div>
                <h2 className="text-lg font-bold text-[#202B24]">Pickup verification</h2>
                <p className="mt-1 text-sm text-[#5B7062]">Show this QR code to your pickup executive.</p>
                <p className="mt-1 font-mono text-xs font-bold text-[#74847A]">Pickup #{pickupCode}</p>
              </div>
              <Button type="button" onClick={close} aria-label="Close pickup verification" className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[#F3F6F4] text-[#304A39]"><X className="h-5 w-5" /></Button>
            </div>

            <div className="mx-auto grid aspect-square w-full max-w-[280px] place-items-center rounded-2xl bg-white p-4">
              {loading ? (
                <div className="flex flex-col items-center gap-2 text-[#1B5E3A]" role="status"><Loader2 className="h-8 w-8 animate-spin" /><span className="text-xs font-semibold">Preparing secure QR code…</span></div>
              ) : error ? (
                <div className="space-y-3 px-3" role="alert"><p className="text-sm font-semibold text-rose-700">{error}</p><Button type="button" onClick={() => {
                  setLoading(true);
                  setError('');
                  void loadQr();
                }} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#1B5E3A] px-4 text-sm font-semibold text-white"><RefreshCw className="h-4 w-4" />Try again</Button></div>
              ) : qrToken ? (
                <QRCodeSVG value={qrToken} size={280} bgColor="#FFFFFF" fgColor="#000000" level="M" marginSize={4} className="h-auto w-full max-w-[280px]" aria-label={`Pickup QR code for ${pickupCode}`} />
              ) : null}
            </div>

            <p className="text-xs font-semibold text-[#1B5E3A]" role="status">{qrToken && !loading ? 'Ready to scan' : ''}</p>
          </DialogSurface>
        </div>,
        document.getElementById('customer-mobile-shell') || document.body,
      )}
    </>
  );
});

PickupQrCard.displayName = 'PickupQrCard';
