"use client";

import { useCallback, useEffect, useState } from 'react';
import { Banknote, Check, Heart, Smartphone } from 'lucide-react';
import { apiClient, getApiErrorMessage } from '../../lib/api-client';

export type SavedBeneficiary = { id: string; method: 'UPI' | 'BANK_TRANSFER'; displayName: string; maskedDestination: string;
  verificationStatus: 'PENDING' | 'VERIFIED' | 'FAILED'; approvalStatus: 'PENDING' | 'APPROVED' | 'REJECTED';
  active: boolean; blocked: boolean; isDefault: boolean; version: number; origin: 'CUSTOMER' | 'EMPLOYEE_ASSISTED' };

export type PaymentPreference = { method: 'CASH' | 'UPI' | 'DONATE'; upiId: string | null };
const methods = [
  { id: 'CASH', label: 'Cash', description: 'Receive cash at your doorstep.', Icon: Banknote },
  { id: 'UPI', label: 'UPI', description: 'Receive payment through UPI.', Icon: Smartphone },
  { id: 'DONATE', label: 'Donation', description: 'Donate your scrap value.', Icon: Heart },
] as const;

export function PaymentMethodsPanel({ onSaved }: { onSaved?: (preference: PaymentPreference) => void } = {}) {
  const [selected, setSelected] = useState<PaymentPreference['method']>('CASH');
  const [upiId, setUpiId] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    const result = await apiClient.get<PaymentPreference>('/customer/payment-preference');
    if (result.success && result.data) {
      setSelected(result.data.method);
      setUpiId(result.data.upiId || '');
      setError('');
    } else setError(getApiErrorMessage(result.error, 'Could not load your payment preference.'));
    setLoading(false);
  }, []);
  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  const save = async () => {
    const trimmed = upiId.trim();
    if (selected === 'UPI' && !/^[a-zA-Z0-9.\-_]{2,64}@[a-zA-Z0-9]{2,64}$/.test(trimmed)) {
      setError('Enter a valid UPI ID, such as example@upi.');
      return;
    }
    setSaving(true);
    setError(''); setMessage('');
    const result = await apiClient.put<PaymentPreference>('/customer/payment-preference', { method: selected, upiId: selected === 'UPI' ? trimmed : undefined });
    if (result.success) {
      setMessage('Default payment method saved for future pickups. Existing pickups are unchanged.');
      window.dispatchEvent(new CustomEvent('aslikaata:payment-preference-updated', { detail: result.data }));
      if (result.data) onSaved?.(result.data);
    } else setError(getApiErrorMessage(result.error, 'Could not save your payment preference.'));
    setSaving(false);
  };

  if (loading) return <p className="py-4 text-sm text-[#5B7062]">Loading payment preference…</p>;
  return <div className="space-y-3 py-3">
    {methods.map(({ id, label, description, Icon }) => <button key={id} type="button" onClick={() => { setSelected(id); setError(''); setMessage(''); }}
      aria-pressed={selected === id} className={`flex w-full items-center gap-3 rounded-xl border p-3 text-left ${selected === id ? 'border-[#1B5E3A] bg-[#EAF4EC]' : 'border-[#DCE7DF] bg-white'}`}>
      <Icon size={20} className="shrink-0 text-[#1B5E3A]" />
      <span className="min-w-0 flex-1"><strong className="block text-sm text-[#202B24]">{label}</strong><span className="text-xs text-[#5B7062]">{description}</span></span>
      <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${selected === id ? 'border-[#1B5E3A] bg-[#1B5E3A] text-white' : 'border-[#9AA89D]'}`}>
        {selected === id && <Check size={13} />}
      </span>
    </button>)}
    {selected === 'UPI' && <label className="block text-xs font-semibold text-[#202B24]">UPI ID
      <input required aria-required="true" autoComplete="off" placeholder="example@upi" value={upiId} onChange={event => { setUpiId(event.target.value); setError(''); }}
        className="mt-1 block w-full rounded-xl border border-[#DCE7DF] bg-white px-3 py-2.5 text-sm" />
      <span className="mt-1 block font-normal text-[#5B7062]">Format validation does not verify account ownership.</span>
    </label>}
    {error && <p role="alert" className="text-xs text-red-700">{error}</p>}
    {message && <p role="status" className="text-xs text-[#1B5E3A]">{message}</p>}
    <button type="button" disabled={saving} onClick={() => void save()} className="w-full rounded-xl bg-[#1B5E3A] py-3 text-sm font-semibold text-white disabled:opacity-50">
      {saving ? 'Saving…' : 'Save payment method'}
    </button>
  </div>;
}
