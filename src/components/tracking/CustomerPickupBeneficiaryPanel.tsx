"use client";

import { useCallback, useEffect, useState } from 'react';
import { apiClient, getApiErrorMessage } from '../../lib/api-client';
import type { SavedBeneficiary } from '../profile/PaymentMethodsPanel';

type Selection = { id: string; beneficiaryId: string; beneficiaryVersion: number; maskedDestination: string; method: string;
  approvalStatus: 'PENDING' | 'APPROVED' | 'REJECTED'; verificationStatus: string; revision: number; summaryHash: string; amountPaise: number; stale: boolean };
type PickupMethods = { enabled: boolean; items: SavedBeneficiary[]; selected: Selection | null };

export function CustomerPickupBeneficiaryPanel({ pickupId, summaryHash, amountPaise }: { pickupId: string; summaryHash: string; amountPaise: number }) {
  const [data, setData] = useState<PickupMethods | null>(null);
  const [beneficiaryId, setBeneficiaryId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const load = useCallback(async () => {
    const response = await apiClient.get<PickupMethods>(`/customer/pickups/${encodeURIComponent(pickupId)}/beneficiaries`);
    if (response.success) { setData(response.data); setError(''); }
    else setError(getApiErrorMessage(response.error, 'Payment destinations could not be loaded.'));
  }, [pickupId]);
  useEffect(() => { void Promise.resolve().then(load); }, [load]);
  const act = async (path: string, body: Record<string, unknown>) => {
    setBusy(true); setError(''); setMessage('');
    const response = await apiClient.post<Selection>(`/customer/pickups/${encodeURIComponent(pickupId)}/beneficiaries/${path}`, body);
    if (response.success) { setMessage('Payment destination preference saved. No payment has been sent.'); await load(); }
    else setError(getApiErrorMessage(response.error, 'Could not save payment destination. Refresh and try again.'));
    setBusy(false);
  };
  if (!data?.enabled) return null;
  const selected = data.selected;
  return <section className="mb-4 space-y-2 rounded-2xl border border-emerald-200 bg-white p-4 text-xs" aria-label="Pickup payment destination">
    <h3 className="font-bold text-emerald-950">Online payment destination</h3>
    <p className="text-slate-600">Final scrap value ₹{(amountPaise / 100).toFixed(2)}. An online payment remains pending until independently confirmed.</p>
    {error && <p role="alert" className="text-rose-700">{error}</p>}{message && <p role="status" className="text-emerald-800">{message}</p>}
    {selected && <div className="rounded-lg bg-slate-50 p-2"><strong>{selected.maskedDestination}</strong><p>{selected.stale || selected.summaryHash !== summaryHash || selected.amountPaise !== amountPaise ? 'Selection is outdated. Review the latest summary and select again.' : selected.approvalStatus === 'PENDING' ? 'Customer approval required' : selected.approvalStatus === 'APPROVED' ? 'Payment destination confirmed by customer' : 'Proposal rejected'} · {selected.verificationStatus === 'VERIFIED' ? 'Verified payment method' : selected.verificationStatus === 'FAILED' ? 'Destination correction or re-verification required' : 'Verification pending'}</p></div>}
    {selected?.approvalStatus === 'PENDING' && !selected.stale && <div className="flex gap-2">{[true, false].map(approved => <button key={String(approved)} disabled={busy} className="rounded-lg border px-3 py-2 text-emerald-800 disabled:opacity-50" onClick={() => void act('decision', { approved, expectedRevision: selected.revision })}>{approved ? 'Approve destination' : 'Reject'}</button>)}</div>}
    <select aria-label="Saved payment method for this pickup" className="w-full rounded-lg border p-2" value={beneficiaryId} onChange={event => setBeneficiaryId(event.target.value)}><option value="">Choose a saved payment method</option>{data.items.filter(item => item.active && !item.blocked && item.approvalStatus === 'APPROVED').map(item => <option key={item.id} value={item.id}>{item.maskedDestination} · {item.verificationStatus === 'VERIFIED' ? 'Verified' : 'Verification pending'}</option>)}</select>
    <button disabled={busy || !beneficiaryId} className="rounded-lg bg-emerald-800 px-3 py-2 font-bold text-white disabled:opacity-50" onClick={() => void act('select', { beneficiaryId, expectedRevision: selected?.revision ?? 0, summaryHash })}>Confirm destination for this pickup</button>
    <p className="text-slate-500">You can add or replace saved methods in Profile → Payment Methods. This choice does not authorize a transfer.</p>
  </section>;
}
