'use client';

import React, { useState } from 'react';
import { Banknote, Smartphone, HeartHandshake, X, Check } from 'lucide-react';
import { apiClient } from '../../lib/api-client';
import { useEffect } from 'react';

export type PaymentPreference = 'CASH' | 'UPI' | 'DONATE';

interface PaymentMethodSheetProps {
  isOpen: boolean;
  onClose: () => void;
  currentPreference?: PaymentPreference | string | null;
  currentUpiId?: string | null;
  currentDonationRecipientId?: string | null;
  onSave: (preference: PaymentPreference, upiId?: string, donationRecipientId?: string) => Promise<void>;
}

const OPTIONS: {
  id: PaymentPreference;
  label: string;
  description: string;
  icon: typeof Banknote;
}[] = [
  {
    id: 'CASH',
    label: 'Cash',
    description: 'Receive cash directly at your doorstep',
    icon: Banknote,
  },
  {
    id: 'UPI',
    label: 'UPI',
    description: 'Pay directly to your UPI ID and confirm receipt',
    icon: Smartphone,
  },
  {
    id: 'DONATE',
    label: 'Donation',
    description: 'Donate your scrap value to community drives',
    icon: HeartHandshake,
  },
];

export function PaymentMethodSheet(props: PaymentMethodSheetProps) {
  if (!props.isOpen) return null;
  return <PaymentMethodSheetContent key={`${props.currentPreference || 'CASH'}:${props.currentUpiId || ''}:${props.currentDonationRecipientId || ''}`} {...props} />;
}

function PaymentMethodSheetContent({
  onClose,
  currentPreference,
  currentUpiId,
  currentDonationRecipientId,
  onSave,
}: PaymentMethodSheetProps) {
  const initialPref: PaymentPreference =
    currentPreference === 'UPI' || currentPreference === 'DONATE' ? currentPreference : 'CASH';

  const [selected, setSelected] = useState<PaymentPreference>(initialPref);
  const [upiId, setUpiId] = useState(currentUpiId || '');
  const [donationRecipientId, setDonationRecipientId] = useState(currentDonationRecipientId || '');
  const [recipients, setRecipients] = useState<Array<{ _id: string; name: string }>>([]);
  useEffect(() => {
    let alive = true;
    void apiClient.getDonationRecipients<Array<{ _id: string; name: string }>>().then((result) => {
      if (alive) setRecipients(result.success && Array.isArray(result.data) ? result.data : []);
    });
    return () => { alive = false; };
  }, []);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedUpi = upiId.trim();
    if (selected === 'UPI') {
      if (!trimmedUpi) {
        setError('Enter your UPI ID to use manual UPI payment.');
        return;
      }
      if (!/^[a-zA-Z0-9.\-_]{2,64}@[a-zA-Z0-9]{2,64}$/.test(trimmedUpi)) {
        setError('Please enter a valid UPI ID (for example: example@upi).');
        return;
      }
    }
    if (selected === 'DONATE' && !donationRecipientId) {
      setError('Select a donation recipient before continuing.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await onSave(selected, selected === 'UPI' ? trimmedUpi || undefined : undefined, selected === 'DONATE' ? donationRecipientId : undefined);
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to save payment method. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-[#FEFEFE] rounded-t-3xl sm:rounded-2xl shadow-2xl border border-[#DCE7DF] overflow-hidden animate-in slide-in-from-bottom-4 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-center pt-3 pb-1 sm:hidden">
          <div className="w-10 h-1 rounded-full bg-[#DCE7DF]" />
        </div>

        <div className="flex items-center justify-between px-5 pt-3 pb-3 border-b border-[#EAF4EC]">
          <div>
            <h3 className="text-[16px] font-bold text-[#202B24] leading-tight">Payment method</h3>
            <p className="text-[12px] text-[#5B7062]">Choose how you want to receive your payout</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close payment method sheet"
            className="p-1.5 rounded-full text-[#74847A] hover:bg-[#EAF4EC] hover:text-[#202B24] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-3">
          <div className="space-y-2">
            {OPTIONS.map((opt) => {
              const Icon = opt.icon;
              const isSelected = selected === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setSelected(opt.id);
                    setError(null);
                  }}
                  className={`w-full flex items-center justify-between gap-3 p-3.5 rounded-xl border text-left transition-all ${
                    isSelected
                      ? 'bg-[#EAF4EC] border-[#1B5E3A]'
                      : 'bg-[#FEFEFE] border-[#DCE7DF] hover:border-[#1B5E3A]/40'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                        isSelected ? 'bg-[#1B5E3A] text-[#FEFEFE]' : 'bg-[#F6F8F6] text-[#5B7062]'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[14px] font-bold text-[#202B24]">{opt.label}</p>
                      <p className="text-[12px] text-[#5B7062] truncate">{opt.description}</p>
                    </div>
                  </div>
                  <div
                    className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 ${
                      isSelected ? 'bg-[#1B5E3A] border-[#1B5E3A] text-[#FEFEFE]' : 'border-[#DCE7DF]'
                    }`}
                  >
                    {isSelected && <Check className="w-3 h-3" />}
                  </div>
                </button>
              );
            })}
          </div>

          {selected === 'UPI' && (
            <div className="pt-1">
              <label htmlFor="pickup-upi-id" className="block text-[12px] font-semibold text-[#202B24] mb-1.5">
                UPI ID <span aria-hidden="true">*</span>
              </label>
              <input
                id="pickup-upi-id"
                required
                aria-required="true"
                type="text"
                value={upiId}
                onChange={(e) => {
                  setUpiId(e.target.value);
                  setError(null);
                }}
                placeholder="example@upi"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE7DF] bg-[#FEFEFE] text-[14px] text-[#202B24] placeholder:text-[#74847A] focus:outline-none focus:border-[#1B5E3A]"
              />
            </div>
          )}
          {selected === 'DONATE' && <div className="pt-1">
            <label htmlFor="pickup-donation-recipient" className="block text-[12px] font-semibold text-[#202B24] mb-1.5">Donation recipient *</label>
            <select id="pickup-donation-recipient" required value={donationRecipientId} onChange={(event) => setDonationRecipientId(event.target.value)} className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE7DF] bg-white text-[14px] text-[#202B24]">
              <option value="">Select a recipient</option>
              {recipients.map((recipient) => <option key={recipient._id} value={recipient._id}>{recipient.name}</option>)}
            </select>
            {!recipients.length && <p className="mt-1 text-xs text-[#5B7062]">No active donation recipients are available.</p>}
          </div>}

          {error && (
            <p className="text-[12px] text-red-700 bg-red-50 border border-red-200 px-3 py-2 rounded-xl">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={saving}
            className="w-full py-3 rounded-xl bg-[#1B5E3A] hover:bg-[#154A2E] text-[#FEFEFE] text-[14px] font-bold transition-colors disabled:opacity-60 mt-2"
          >
            {saving ? 'Saving...' : 'Save payment method'}
          </button>
        </form>
      </div>
    </div>
  );
}
