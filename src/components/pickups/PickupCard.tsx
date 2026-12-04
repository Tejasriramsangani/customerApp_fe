"use client";

import React, { useState } from 'react';
import { BadgeCheck, Banknote, CalendarDays, CheckCircle2, ChevronRight, Clock3, HeartHandshake, MapPin, PackageCheck, PackageOpen, Smartphone, UserRound, XCircle } from 'lucide-react';

type PickupCategory = { _id?: string; name?: string; imageUrl?: string | null; iconUrl?: string | null };
export interface PickupItemData {
  _id?: string; id?: string; pickupCode: string; status: string; scheduledDate: string; createdAt?: string; updatedAt?: string;
  timeSlotSnapshot?: { displayLabel?: string; startTime?: string; endTime?: string };
  addressSnapshot?: { label?: string; addressLabel?: string; houseNumber?: string; line1?: string; line2?: string; city?: string; pincode?: string; landmark?: string | null };
  locationLabel?: string; categories?: Array<PickupCategory | string>;
  assignment?: { employeeName?: string; employeeCode?: string; employeeVerified?: boolean; employeePhotoUrl?: string | null };
  totals?: { netWeightGrams?: number; totalAmount?: number; totalAmountPaise?: number };
  settlementPreference?: string; cancellation?: { reason?: string; cancelledAt?: string }; cancellationReason?: string; cancelReason?: string;
  timestamps?: { completedAt?: string; cancelledAt?: string; assignedAt?: string };
}
interface PickupCardProps { pickup: PickupItemData; onClick: () => void }

const STATUS_COPY: Record<string, { title: string; helper: string }> = {
  REQUESTED: { title: 'Pickup requested', helper: 'We are preparing your doorstep pickup.' },
  SCHEDULED: { title: 'Pickup scheduled', helper: 'Your preferred collection slot is confirmed.' },
  ASSIGNED: { title: 'Executive assigned', helper: 'Your pickup executive is ready.' },
  ON_THE_WAY: { title: 'Executive on the way', helper: 'Your executive is travelling to your address.' },
  ARRIVED: { title: 'Executive arrived', helper: 'Show your QR code to begin collection.' },
  VERIFIED: { title: 'Collection started', helper: 'Your scrap is being checked and weighed.' },
  IN_PROGRESS: { title: 'Collection in progress', helper: 'Your scrap is being checked and weighed.' },
  MEASURED: { title: 'Weighing completed', helper: 'Your collection summary is being prepared.' },
  SUMMARY_READY: { title: 'Scrap summary ready', helper: 'Review the final weight, value and payment.' },
  CUSTOMER_CONFIRMED: { title: 'Collection confirmed', helper: 'Completion is being securely recorded.' },
  PAYMENT_PENDING: { title: 'Payment processing', helper: 'Your verified payment is being processed.' },
  SETTLED: { title: 'Payment successful', helper: 'Your pickup and payment are complete.' },
  OTP_VERIFIED: { title: 'Collection confirmed', helper: 'Your pickup completion was verified.' },
  INVOICED: { title: 'Pickup completed', helper: 'Your receipt is ready.' },
  COMPLETED: { title: 'Pickup completed', helper: 'Thank you for recycling with ASLI KAATA.' },
  CANCELLED: { title: 'Pickup cancelled', helper: 'This pickup request is no longer active.' },
  FAILED: { title: 'Pickup cancelled', helper: 'This pickup could not be completed.' },
};
const COMPLETED = new Set(['COMPLETED', 'SETTLED', 'OTP_VERIFIED', 'INVOICED']);
const CANCELLED = new Set(['CANCELLED', 'FAILED']);
const formatDate = (value?: string) => {
  if (!value) return 'Date unavailable';
  const date = new Date(value.length === 10 ? `${value}T12:00:00` : value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
};
const formatMoney = (pickup: PickupItemData) => {
  const raw = pickup.totals?.totalAmountPaise ?? pickup.totals?.totalAmount;
  if (raw == null) return null;
  const rupees = pickup.totals?.totalAmountPaise != null ? raw / 100 : raw;
  return `₹${rupees.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
};
const paymentLabel = (value?: string) => value === 'UPI' ? 'UPI' : value === 'DONATE' ? 'Donation' : value === 'BANK_TRANSFER' ? 'Bank transfer' : 'Cash';

export const PickupCard: React.FC<PickupCardProps> = ({ pickup, onClick }) => {
  const [failedPhoto, setFailedPhoto] = useState(false);
  const cancelled = CANCELLED.has(pickup.status); const completed = COMPLETED.has(pickup.status);
  const copy = STATUS_COPY[pickup.status] || { title: pickup.status.replaceAll('_', ' ').toLowerCase(), helper: 'Open this pickup to view its latest details.' };
  const categories = Array.isArray(pickup.categories) ? pickup.categories : [];
  const namedCategories = categories.map((item) => typeof item === 'string' ? item : item.name || '').filter(Boolean);
  const address = [pickup.addressSnapshot?.houseNumber, pickup.addressSnapshot?.line1, pickup.addressSnapshot?.line2, pickup.addressSnapshot?.city, pickup.addressSnapshot?.pincode].filter(Boolean).join(', ') || pickup.locationLabel || 'Address unavailable';
  const addressLabel = pickup.addressSnapshot?.label || pickup.addressSnapshot?.addressLabel || 'Pickup address';
  const amount = formatMoney(pickup); const reason = pickup.cancellation?.reason || pickup.cancellationReason || pickup.cancelReason;
  const employeeName = pickup.assignment?.employeeName || 'Pickup executive';
  const employeePhoto = pickup.assignment?.employeePhotoUrl && !failedPhoto ? pickup.assignment.employeePhotoUrl : '/illustrations/smiling-courier-green-avatar.webp';
  const StatusIcon = cancelled ? XCircle : completed ? CheckCircle2 : pickup.status === 'REQUESTED' ? PackageOpen : PackageCheck;
  const PaymentIcon = pickup.settlementPreference === 'UPI' ? Smartphone : pickup.settlementPreference === 'DONATE' ? HeartHandshake : Banknote;
  return (
    <article role="button" tabIndex={0} aria-label={`${copy.title}, pickup ${pickup.pickupCode}. View details`} onClick={onClick}
      onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onClick(); } }}
      className="w-full overflow-hidden rounded-2xl border border-[#DCE7DF] bg-[#FEFEFE] text-left transition-[background-color,transform] duration-150 motion-reduce:transition-none active:bg-[#F7FAF7] active:scale-[0.995] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B5E3A]">
      <header className={`flex items-center gap-3 px-3.5 py-3 ${cancelled ? 'bg-[#FFF4F4]' : 'bg-[#EAF4EC]'}`}>
        <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-full text-white ${cancelled ? 'bg-[#A84848]' : 'bg-[#1B5E3A]'}`}><StatusIcon className="h-5 w-5" aria-hidden="true" /></span>
        <span className="min-w-0 flex-1"><span className={`block text-[13px] font-bold ${cancelled ? 'text-[#8D3434]' : 'text-[#1B5E3A]'}`}>{copy.title}</span><span className="mt-0.5 block text-[11px] leading-4 text-[#5B7062]">{copy.helper}</span></span>
        <span className="shrink-0 self-start pt-0.5 text-[10px] font-semibold text-[#74847A]">#{pickup.pickupCode}</span>
      </header>
      <div className="space-y-3 p-3.5">
        {completed && amount ? <div className="flex items-end justify-between gap-3 rounded-xl bg-[#F6FAF7] px-3 py-2.5"><div><p className="text-[10px] font-semibold uppercase tracking-wide text-[#74847A]">Final value</p><p className="mt-0.5 text-xl font-extrabold text-[#1B5E3A]">{amount}</p></div><div className="text-right text-[11px] text-[#5B7062]"><p>{paymentLabel(pickup.settlementPreference)}</p><p className="mt-0.5 font-semibold text-[#202B24]">{formatDate(pickup.timestamps?.completedAt || pickup.updatedAt)}</p></div></div> :
          <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-2.5"><span className="grid h-11 w-11 place-items-center rounded-xl bg-[#F3F7F4] text-center"><span className="text-[10px] font-bold uppercase leading-3 text-[#1B5E3A]">{formatDate(pickup.scheduledDate).split(' ').slice(0, 2).join(' ')}</span></span><div className="min-w-0 self-center"><p className="flex items-center gap-1.5 text-[12px] font-bold text-[#202B24]"><CalendarDays className="h-3.5 w-3.5 text-[#1B5E3A]" />{formatDate(pickup.scheduledDate)}</p><p className="mt-1 flex items-center gap-1.5 text-[11px] text-[#5B7062]"><Clock3 className="h-3.5 w-3.5" />{pickup.timeSlotSnapshot?.displayLabel || 'Time to be confirmed'}</p></div></div>}
        <div className="flex items-start gap-2.5"><MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#1B5E3A]" /><div className="min-w-0"><p className="text-[11px] font-bold text-[#202B24]">{addressLabel}</p><p className="mt-0.5 line-clamp-2 text-[11px] leading-4 text-[#5B7062]">{address}</p></div></div>
        {!completed && !cancelled && categories.length > 0 && <div className="flex items-center gap-2.5"><div className="flex shrink-0 -space-x-2" aria-label="Selected scrap categories">{categories.slice(0, 3).map((item, index) => { const category = typeof item === 'string' ? null : item; const src = category?.imageUrl || category?.iconUrl; return <span key={category?._id || `${typeof item === 'string' ? item : category?.name}-${index}`} className="grid h-8 w-8 place-items-center overflow-hidden rounded-full border-2 border-white bg-[#EAF4EC]">{src ? <img src={src} alt="" className="h-full w-full object-contain p-1" /> : <PackageOpen className="h-4 w-4 text-[#1B5E3A]" />}</span>; })}</div><p className="min-w-0 text-[11px] text-[#5B7062]"><strong className="text-[#202B24]">{namedCategories.slice(0, 2).join(', ') || 'Selected scrap'}</strong>{categories.length > 2 ? ` +${categories.length - 2} more` : ''}</p></div>}
        {!cancelled && pickup.assignment?.employeeName && <div className="flex items-center gap-2.5 rounded-xl bg-[#F7FAF7] px-2.5 py-2"><img src={employeePhoto} onError={() => setFailedPhoto(true)} alt="" className="h-9 w-9 shrink-0 rounded-full border border-[#DCE7DF] bg-white object-cover" /><div className="min-w-0 flex-1"><p className="truncate text-[11px] font-bold text-[#202B24]">{employeeName}</p><p className="text-[10px] text-[#74847A]">Assigned pickup executive</p>{pickup.assignment.employeeCode && <p className="mt-0.5 flex items-center gap-1 text-[10px] text-[#5B7062]">ID: <strong className="font-mono text-[#304A39]">{pickup.assignment.employeeCode}</strong>{pickup.assignment.employeeVerified && <BadgeCheck aria-label="Verified employee" className="h-3.5 w-3.5 text-[#1B5E3A]" />}</p>}</div><UserRound className="h-4 w-4 text-[#1B5E3A]" /></div>}
        {!completed && !cancelled && <div className="flex items-center gap-2 text-[11px] text-[#5B7062]"><PaymentIcon className="h-4 w-4 text-[#1B5E3A]" /><span>Payment: <strong className="text-[#202B24]">{paymentLabel(pickup.settlementPreference)}</strong></span></div>}
        {cancelled && reason && <p className="rounded-xl bg-[#FFF7F7] px-3 py-2 text-[11px] leading-4 text-[#744747]"><strong>Reason:</strong> {reason}</p>}
        <div className="flex items-center justify-end border-t border-[#EDF2EE] pt-2.5 text-[12px] font-bold text-[#1B5E3A]">View details <ChevronRight className="ml-1 h-4 w-4" /></div>
      </div>
    </article>
  );
};
