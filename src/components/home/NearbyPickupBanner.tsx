"use client";

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronRight, CircleCheck, ClipboardCheck, PackageCheck, QrCode, Wallet, X } from 'lucide-react';
import { Button, DialogSurface } from '../ui';
import { PickupQrCard } from '../tracking/PickupQrCard';
import { apiClient } from '../../lib/api-client';

interface PickupItemSnapshot {
  unit?: string;
  netWeightGrams?: number;
}

interface HomePickup {
  _id?: string;
  id?: string;
  pickupCode?: string;
  status: string;
  assignment?: { employeeName?: string; employeePhotoUrl?: string } | null;
  items?: PickupItemSnapshot[];
  totals?: { netWeightGrams?: number; totalAmount?: number };
  confirmation?: { summaryHash?: string | null };
  settlementPreference?: string;
  timestamps?: { completedAt?: string | null };
}

interface NearbyPickupBannerProps {
  pickups: HomePickup[];
  onOpenDetails: (pickup: HomePickup) => void;
}

type PaymentState = { payoutStatus?: string; truthfulPaymentStatus?: string; amountPaise?: number | null; method?: string | null; canContinueJourney?: boolean; loadFailed?: boolean };
const DEFAULT_AVATAR = '/illustrations/smiling-courier-green-avatar.png';
const idOf = (pickup: HomePickup) => String(pickup._id || pickup.id || '');
const executiveOf = (pickup: HomePickup) => pickup.assignment?.employeeName?.trim() || 'Your pickup executive';
const COLLECTION_STATUSES = new Set(['VERIFIED', 'IN_PROGRESS', 'MEASURED']);
const SUMMARY_STATUSES = new Set(['SUMMARY_READY', 'CUSTOMER_CONFIRMED', 'PAYMENT_PENDING', 'SETTLED']);

function ExecutivePhoto({ url }: { url?: string }) {
  const [failed, setFailed] = useState(false);
  // A changed source remounts this component via its key in the caller.
  return <img src={!failed && url ? url : DEFAULT_AVATAR} onError={() => setFailed(true)} alt="Pickup executive" className="h-[68px] w-[68px] shrink-0 rounded-full bg-white object-cover" />;
}

function LifecycleCard({ pickup, stage, payment, onAction, onQr }: {
  pickup: HomePickup;
  stage: 'arrival' | 'collection' | 'summary' | 'payment';
  payment?: PaymentState;
  onAction: () => void;
  onQr: () => void;
}) {
  const donated = stage === 'payment' && payment?.method === 'DONATE' && payment?.canContinueJourney === true;
  const paid = payment?.canContinueJourney === true && payment.payoutStatus === 'CONFIRMED'
    && (!payment.truthfulPaymentStatus || payment.truthfulPaymentStatus === 'SUCCESSFUL');
  const failed = payment?.payoutStatus === 'FAILED' || payment?.payoutStatus === 'REVERSED'
    || ['UNSUCCESSFUL', 'PARTIALLY_REVERSED', 'UNDER_INVESTIGATION'].includes(payment?.truthfulPaymentStatus || '');
  const checkingPayment = stage === 'payment' && !payment;
  const unavailablePayment = stage === 'payment' && payment?.loadFailed === true;
  const unknownPayment = stage === 'payment' && ['UNKNOWN', 'NOT_RECORDED'].includes(payment?.payoutStatus || '');
  const bankProcessing = stage === 'payment' && payment?.method === 'BANK_TRANSFER' && payment?.payoutStatus === 'PENDING_CONFIRMATION';
  const status = stage === 'arrival' ? 'Executive arrived' : stage === 'collection' ? 'Collection in progress'
    : stage === 'summary' ? 'Weighing completed' : checkingPayment ? 'Checking payment status' : unavailablePayment ? 'Payment status unavailable' : donated ? 'Donation confirmed' : unknownPayment ? 'Payment status unknown' : paid ? 'Payment successful' : failed ? 'Payment needs attention' : bankProcessing ? 'Payment processing' : 'Payment pending';
  const title = stage === 'arrival' ? 'Your executive is here!' : stage === 'collection' ? 'Scrap collection underway'
    : stage === 'summary' ? 'Your scrap summary is ready!' : checkingPayment ? 'Collection completed' : donated ? 'Your donation is confirmed!' : paid ? "You’ve been paid!" : failed ? 'Payment needs review' : bankProcessing ? 'Your payment is on its way!' : 'Payment needs confirmation';
  const guidance = stage === 'arrival' ? 'Show your QR code to begin pickup.' : stage === 'collection'
    ? 'Your scrap is being weighed and recorded.' : stage === 'summary'
      ? pickup.settlementPreference === 'DONATE' ? 'Review your summary and authorize your donation before sharing the OTP.'
        : 'Review your scrap summary and confirm full payment before sharing the OTP.' : donated
        ? 'Thank you for donating your scrap value.' : paid
        ? 'Thank you for recycling with ASLI KAATA.' : checkingPayment ? 'We are checking the latest payment status.' : unavailablePayment ? 'We cannot confirm payment status right now. Please try again shortly.' : unknownPayment ? 'Payment confirmation is not recorded. View pickup details.' : failed ? 'Please check the pickup payment details.' : "We’ll update you once your payment is completed.";
  const Icon = stage === 'summary' ? ClipboardCheck : paid || donated ? CircleCheck : Wallet;
  const weight = (pickup.items || []).reduce((sum, item) => sum + (['PIECE', 'PCS'].includes(String(item.unit).toUpperCase()) ? 0 : Number(item.netWeightGrams) || 0), 0);
  const amount = pickup.totals?.totalAmount;
  const action = stage === 'collection' ? 'View collection' : stage === 'summary' ? 'Review summary & OTP'
    : stage === 'payment' ? (paid ? 'View transaction details' : 'View payment details') : 'View pickup';

  return <article className="overflow-hidden rounded-[15px] border border-[#DCE7DF] bg-[#FEFEFE]">
    <div className={`${bankProcessing ? 'bg-[#FFF8E3]' : 'bg-[#EAF4EC]'} p-3`}>
      <div className="flex items-center justify-between gap-2 text-[11px] leading-4">
        <span className="flex min-w-0 items-center gap-1.5 font-medium text-[#1B5E3A]"><span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#299653]" />{status}</span>
        <span className="shrink-0 text-[#74847A]">#{pickup.pickupCode}</span>
      </div>
      <div className="mt-2.5 flex items-center gap-3">
        {stage === 'arrival' ? <ExecutivePhoto key={pickup.assignment?.employeePhotoUrl || DEFAULT_AVATAR} url={pickup.assignment?.employeePhotoUrl} />
          : <span className="flex h-[68px] w-[68px] shrink-0 items-center justify-center rounded-full bg-[#1B5E3A] text-white"><Icon size={29} strokeWidth={1.8} /></span>}
        <div className="min-w-0">
          <h3 className="text-[16px] font-bold leading-5 text-[#1B5E3A]">{title}</h3>
          <p className="mt-1 text-[13px] font-semibold leading-4 text-[#304A39]">{stage === 'payment' ? (paid ? 'Payment completed successfully' : 'Collection successfully verified') : executiveOf(pickup)}</p>
          <p className="mt-1 text-[12px] leading-[17px] text-[#5B7062]">{guidance}</p>
        </div>
      </div>
      {stage === 'summary' && typeof amount === 'number' && Number.isFinite(amount) && <div className="mt-3 grid grid-cols-3 rounded-[9px] bg-white py-2 text-center">
        <div className="border-r border-[#DCE7DF] px-1"><p className="text-[10px] text-[#74847A]">Scrap items</p><p className="text-[13px] font-semibold text-[#202B24]">{pickup.items?.length ?? 0}</p></div>
        <div className="border-r border-[#DCE7DF] px-1"><p className="text-[10px] text-[#74847A]">Total weight</p><p className="text-[13px] font-semibold text-[#202B24]">{weight ? `${Number((weight / 1000).toFixed(2))} kg` : '—'}</p></div>
        <div className="px-1"><p className="text-[10px] text-[#74847A]">Total value</p><p className="text-[13px] font-semibold text-[#1B5E3A]">₹{(amount / 100).toFixed(2)}</p></div>
      </div>}
      {stage === 'payment' && typeof payment?.amountPaise === 'number' && <div className="mt-3 flex items-center justify-between rounded-[9px] bg-white px-3 py-2 text-[12px]"><span className="text-[#74847A]">{donated ? 'Scrap value donated' : paid ? 'Amount paid' : 'Amount payable'}</span><strong className="text-[#1B5E3A]">₹{(payment.amountPaise / 100).toFixed(2)}</strong></div>}
    </div>
    <div className="flex gap-2 p-3">
      {stage === 'arrival' ? <>
        <Button type="button" onClick={onQr} className="flex h-11 min-w-0 flex-[2] items-center justify-center gap-2 rounded-[11px] bg-[#1B5E3A] px-2 text-[13px] font-semibold text-white"><QrCode size={17} />Show QR code</Button>
        <Button type="button" onClick={onAction} className="flex h-11 min-w-0 flex-1 items-center justify-center gap-1 rounded-[11px] bg-[#EAF4EC] text-[13px] font-semibold text-[#1B5E3A]">Details<ChevronRight size={15} /></Button>
      </> : <Button type="button" onClick={onAction} className="flex h-11 w-full items-center justify-center gap-2 rounded-[11px] bg-[#1B5E3A] text-[13px] font-semibold text-white"><PackageCheck size={16} />{action}<ChevronRight size={15} /></Button>}
    </div>
  </article>;
}

// A committed completion is shown briefly once per customer device. The timestamp is
// persisted so a refresh or reconnect cannot turn it into a permanent Home card.
const COMPLETION_CARD_WINDOW_MS = 12_000;
function CompletedLifecycleCard({ pickup, payment, onAction }: {
  pickup: HomePickup; payment?: PaymentState; onAction: () => void;
}) {
  const id = idOf(pickup);
  const key = `aslikaata:completion-card:${id}:${pickup.timestamps?.completedAt || 'completed'}`;
  const successful = payment?.canContinueJourney === true
    && (payment.method === 'DONATE' || (payment.payoutStatus === 'CONFIRMED'
      && (!payment.truthfulPaymentStatus || payment.truthfulPaymentStatus === 'SUCCESSFUL')));
  const [expired, setExpired] = useState(() => {
    if (typeof window === 'undefined') return false;
    const firstSeen = Number(window.localStorage.getItem(key));
    return firstSeen > 0 && Date.now() - firstSeen >= COMPLETION_CARD_WINDOW_MS;
  });
  useEffect(() => {
    if (!successful || expired) return;
    let firstSeen = Number(window.localStorage.getItem(key));
    if (!firstSeen || firstSeen > Date.now()) {
      firstSeen = Date.now();
      window.localStorage.setItem(key, String(firstSeen));
    }
    const remaining = Math.max(0, COMPLETION_CARD_WINDOW_MS - (Date.now() - firstSeen));
    const timer = window.setTimeout(() => setExpired(true), remaining);
    return () => window.clearTimeout(timer);
  }, [expired, key, successful]);
  if (successful && expired) return null;
  return <LifecycleCard pickup={pickup} stage="payment" payment={payment} onAction={onAction} onQr={() => undefined} />;
}

export const NearbyPickupBanner: React.FC<NearbyPickupBannerProps> = ({ pickups, onOpenDetails }) => {
  const [qrPickupId, setQrPickupId] = useState<string | null>(null);
  const [payments, setPayments] = useState<Record<string, PaymentState>>({});
  const completedPickupIds = pickups.filter((p) => p.status === 'COMPLETED')
    .slice(0, 10).map(idOf).filter(Boolean);
  const completedIds = completedPickupIds.join(',');
  useEffect(() => {
    if (!completedIds) return;
    let active = true;
    const load = async () => {
      const results = await Promise.all(completedIds.split(',').map(async (id) => {
        try { const response = await apiClient.get<PaymentState>(`/customer/pickups/${id}/payment-status`); return [id, response.success && response.data ? response.data : { loadFailed: true }] as const; }
        catch { return [id, { loadFailed: true }] as const; }
      }));
      if (active) setPayments((current) => ({ ...current, ...Object.fromEntries(results) }));
    };
    void load();
    const timer = window.setInterval(() => void load(), 30000);
    return () => { active = false; window.clearInterval(timer); };
  }, [completedIds]);

  const qrPickup = pickups.find((p) => idOf(p) === qrPickupId && p.status === 'ARRIVED');
  const visible = pickups.filter((p) => p.status === 'ARRIVED' || COLLECTION_STATUSES.has(p.status) || SUMMARY_STATUSES.has(p.status)
    || (p.status === 'COMPLETED' && completedPickupIds.includes(idOf(p))));
  if (!visible.length) return null;

  return <div className="space-y-2.5">{visible.map((pickup) => {
    const stage = pickup.status === 'ARRIVED' ? 'arrival' : COLLECTION_STATUSES.has(pickup.status) ? 'collection'
      : SUMMARY_STATUSES.has(pickup.status) ? 'summary' : 'payment';
    return stage === 'payment'
      ? <CompletedLifecycleCard key={idOf(pickup)} pickup={pickup} payment={payments[idOf(pickup)]}
          onAction={() => onOpenDetails(pickup)} />
      : <LifecycleCard key={idOf(pickup)} pickup={pickup} stage={stage} payment={payments[idOf(pickup)]}
          onAction={() => onOpenDetails(pickup)} onQr={() => setQrPickupId(idOf(pickup))} />;
  })}
    {qrPickup && typeof document !== 'undefined' && createPortal(<div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/70 sm:items-center" role="dialog" aria-label="Pickup QR code">
      <DialogSurface onClose={() => setQrPickupId(null)} label="Pickup QR code" className="customer-modal-panel max-h-[92vh] w-full max-w-md space-y-3 overflow-y-auto rounded-t-3xl bg-white p-5 sm:rounded-3xl">
        <div className="flex items-center justify-between"><div><p className="text-[11px] text-slate-500">Pickup #{qrPickup.pickupCode}</p><h3 className="text-lg font-bold">Show this to {executiveOf(qrPickup)}</h3></div><Button type="button" onClick={() => setQrPickupId(null)} aria-label="Close" className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100"><X size={17} /></Button></div>
        <PickupQrCard pickupId={idOf(qrPickup)} pickupCode={qrPickup.pickupCode || ''} status={qrPickup.status} emphasized />
      </DialogSurface>
    </div>, document.getElementById('customer-mobile-shell') || document.body)}
  </div>;
};
