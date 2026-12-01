"use client";

import { Button } from '../ui';
import React, { useCallback, useState } from 'react';
import { KeyRound, Loader2 } from 'lucide-react';
import { apiClient, getApiErrorMessage } from '../../lib/api-client';

interface ClosingCodeCardProps {
  pickupId: string;
  pickupCode: string;
  status: string;
  paymentMethod?: string;
}

/** The code is available from the moment the weighing summary is ready until the pickup is completed. */
const SHOW_FOR = ['SUMMARY_READY', 'CUSTOMER_CONFIRMED', 'PAYMENT_PENDING', 'SETTLED'];
type ClosingCodeResponse = { code?: string; delivery?: 'SMS'; expiresAt?: string; authorization?: {
  purpose: 'ONLINE_PAYOUT_AUTHORIZATION' | 'CASH_RECEIPT_ACKNOWLEDGMENT'; amountPaise: number;
  method: string; maskedDestination: string | null;
} };

/**
 * The completion challenge is shown in-app in the legacy flow and delivered by SMS when
 * transaction authorization is enabled. The customer reviews the bound summary first.
 */
export const ClosingCodeCard: React.FC<ClosingCodeCardProps> = ({ pickupId, pickupCode, status, paymentMethod = 'CASH' }) => {
  const [code, setCode] = useState('');
  const [expiresAt, setExpiresAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [authorization, setAuthorization] = useState<ClosingCodeResponse['authorization']>();
  const [delivery, setDelivery] = useState<ClosingCodeResponse['delivery']>();
  const [acknowledged, setAcknowledged] = useState(false);

  const canShow = SHOW_FOR.includes(status);

  const load = useCallback(
    async (refresh = false) => {
      if (!pickupId || !canShow || !acknowledged) return;
      setLoading(true);
      setError('');
      try {
        const res = refresh ? await apiClient.resendClosingOtp<ClosingCodeResponse>(pickupId, true) : await apiClient.getClosingCode<ClosingCodeResponse>(pickupId, true);
        if (res.success && (res.data?.code || res.data?.delivery === 'SMS')) {
          setCode(res.data.code ? String(res.data.code) : '');
          setDelivery(res.data.delivery);
          setExpiresAt(res.data.expiresAt ? String(res.data.expiresAt) : null);
          setAuthorization(res.data.authorization);
        } else {
          setCode('');
          setDelivery(undefined);
          setAuthorization(undefined);
          setError(getApiErrorMessage(res.error, 'Could not load your completion code.'));
        }
      } catch (error: unknown) {
        setError(error instanceof Error ? error.message : 'Could not load your completion code.');
      } finally {
        setLoading(false);
      }
    },
    [pickupId, canShow, acknowledged],
  );

  if (!canShow) return null;

  const expiresLabel = expiresAt
    ? new Date(expiresAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
    : null;

  return (
    <div className="w-full rounded-2xl border border-[#DCE7DF] bg-[#EAF4EC] p-4 space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <KeyRound className="w-4 h-4 text-emerald-800" />
            Collection confirmation OTP
          </div>
          <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">
            {authorization?.purpose === 'ONLINE_PAYOUT_AUTHORIZATION' || paymentMethod === 'BANK_TRANSFER'
              ? 'Review your scrap summary and share the OTP to confirm your collection and proceed with payment. The transfer is not yet confirmed.'
              : paymentMethod === 'DONATE'
                ? 'Review your scrap summary and confirm your donation choice before sharing the OTP.'
                : 'Review your scrap summary and confirm that you have received the full payment before sharing the OTP.'}
          </p>
        </div>
      </div>

      <label className="flex items-start gap-2 rounded-xl bg-white p-3 text-xs leading-5 text-[#304A39]">
        <input type="checkbox" checked={acknowledged} onChange={(event) => setAcknowledged(event.target.checked)} className="mt-1 accent-[#1B5E3A]" />
        <span>{paymentMethod === 'BANK_TRANSFER'
          ? 'I have reviewed the final scrap summary and authorize the payment workflow.'
          : paymentMethod === 'DONATE'
            ? 'I have reviewed the final scrap summary and confirm my donation choice.'
            : 'I have reviewed the final scrap summary and received the full payment.'}</span>
      </label>
      {!code && delivery !== 'SMS' && <Button type="button" onClick={() => void load()} disabled={loading || !acknowledged}
        className="w-full rounded-xl bg-[#1B5E3A] py-3 text-sm font-semibold text-white disabled:opacity-50">
        {loading ? 'Requesting code…' : 'Get completion code'}
      </Button>}

      {loading && !code ? (
        <div className="py-6 flex items-center justify-center gap-2 text-slate-400">
          <Loader2 className="w-5 h-5 animate-spin text-emerald-700" />
          <span className="text-xs font-bold">Getting your code…</span>
        </div>
      ) : error && !code ? (
        <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-semibold">{error}</div>
      ) : delivery === 'SMS' ? (
        <p className="rounded-2xl border border-emerald-200 bg-white p-4 text-center text-sm font-semibold text-emerald-900">
          Your completion code was requested by SMS. Check your phone and share it only after reviewing this transaction.
        </p>
      ) : (
        <div className="flex items-center justify-center gap-2" aria-label={`Completion code ${code.split('').join(' ')}`}>
          {code.split('').map((digit, i) => (
            <span
              key={i}
              className="w-11 h-14 rounded-2xl bg-white border border-[#DCE7DF] flex items-center justify-center font-mono font-bold text-2xl text-[#1B5E3A]"
            >
              {digit}
            </span>
          ))}
        </div>
      )}

      <div className="rounded-xl bg-white p-3">
        <p className="text-[11px] text-[#304A39] leading-relaxed font-medium">
          {authorization?.purpose === 'ONLINE_PAYOUT_AUTHORIZATION'
            ? <>Authorize ₹{(authorization.amountPaise / 100).toFixed(2)} to <strong>{authorization.maskedDestination}</strong> only if it is your payment destination. Payment remains pending until confirmed.</>
            : paymentMethod === 'BANK_TRANSFER'
              ? <>Share this code only after reviewing the final amount for pickup {pickupCode}. The electronic transfer is not yet confirmed.</>
              : paymentMethod === 'DONATE'
                ? <>Share this code after reviewing the donation amount and recipient for pickup {pickupCode}.</>
                : <>Tell this code to the pickup executive <strong>only after receiving the full {paymentMethod === 'UPI' ? 'UPI' : 'cash'} payment</strong>. It acknowledges ₹{authorization ? (authorization.amountPaise / 100).toFixed(2) : 'shown above'} for pickup {pickupCode}.</>}
        </p>
      </div>

      {expiresLabel && (code || delivery === 'SMS') && (
        <p className="text-[11px] text-center text-slate-400 font-semibold">
          Valid until {expiresLabel}
        </p>
      )}
    </div>
  );
};
