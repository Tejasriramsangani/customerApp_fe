"use client";

import React, { useCallback, useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Loader2, QrCode, X } from 'lucide-react';
import { apiClient, getApiErrorMessage } from '../../lib/api-client';

interface PickupQrCardProps {
  pickupId: string;
  pickupCode: string;
  status: string;
  emphasized?: boolean;
}

export const PickupQrCard: React.FC<PickupQrCardProps> = ({ pickupId, pickupCode, status }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [qrToken, setQrToken] = useState('');
  const [expiresAt, setExpiresAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const canShow = ['ASSIGNED', 'ON_THE_WAY', 'ARRIVED'].includes(status);

  const loadQr = useCallback(async () => {
    if (!pickupId || !canShow) return;
    setLoading(true);
    setError('');
    try {
      const res = await apiClient.getQr<{ qrToken?: string; token?: string; expiresAt?: string }>(pickupId);
      if (res.success && res.data) {
        const token = res.data.qrToken || res.data.token || '';
        setQrToken(token);
        setExpiresAt(res.data.expiresAt ? String(res.data.expiresAt) : null);
        if (!token) setError('Pickup verification is temporarily unavailable.');
      } else {
        setQrToken('');
        setError(getApiErrorMessage(res.error, 'Could not load pickup QR.'));
      }
    } catch {
      setError('Could not load pickup QR.');
    } finally {
      setLoading(false);
    }
  }, [pickupId, canShow]);

  useEffect(() => {
    if (isOpen && canShow) {
      void loadQr();
    }
  }, [isOpen, canShow, loadQr]);

  // Automatic silent renewal ~1 min before expiry when QR sheet is open
  useEffect(() => {
    if (!isOpen || !expiresAt || !canShow) return;
    const ms = new Date(expiresAt).getTime() - Date.now() - 60_000;
    const timer = window.setTimeout(() => void loadQr(), Math.max(1000, ms));
    return () => window.clearTimeout(timer);
  }, [isOpen, expiresAt, canShow, loadQr]);

  if (!canShow) return null;

  return (
    <>
      <section aria-label="Pickup verification" className="w-full rounded-2xl border border-[#DCE7DF] bg-[#EAF4EC] p-3.5 space-y-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#FEFEFE] text-[#1B5E3A] flex items-center justify-center shrink-0 border border-[#DCE7DF]">
            <QrCode className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-[#202B24]">Pickup verification</h2>
            <p className="text-xs text-[#5B7062] leading-snug">
              Show your QR code to your executive when they arrive.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setIsOpen(true)}
          className="w-full min-h-[44px] rounded-xl bg-[#1B5E3A] hover:bg-[#154b2e] text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer active:scale-[0.99] transition"
        >
          <QrCode className="w-4 h-4 text-white" />
          <span>Show QR code</span>
        </button>
      </section>

      {isOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/70 flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Pickup verification QR code"
        >
          <div className="w-full max-w-sm rounded-t-3xl sm:rounded-3xl bg-[#FEFEFE] p-5 pb-safe space-y-4 text-center">
            <div className="flex items-center justify-between">
              <div className="text-left">
                <h3 className="text-base font-bold text-[#202B24]">Pickup verification</h3>
                <p className="text-xs font-mono font-bold text-[#5B7062]">#{pickupCode}</p>
              </div>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Close"
                className="w-8 h-8 rounded-full bg-[#F6F8F6] text-[#5B7062] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-2xl border border-[#DCE7DF] bg-white p-5 flex items-center justify-center min-h-[220px]">
              {loading ? (
                <Loader2 className="w-8 h-8 animate-spin text-[#1B5E3A]" />
              ) : error ? (
                <p className="text-xs text-rose-600 font-semibold">{error}</p>
              ) : qrToken ? (
                <QRCodeSVG value={qrToken} size={192} bgColor="#FFFFFF" fgColor="#151B18" level="M" />
              ) : null}
            </div>

            <p className="text-xs text-[#5B7062] leading-relaxed">
              Ask your assigned executive to scan this QR code to verify your pickup and start weighing.
            </p>
          </div>
        </div>
      )}
    </>
  );
};
