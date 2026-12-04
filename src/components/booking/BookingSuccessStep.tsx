"use client";
import Image from 'next/image';
import { useRef, useState } from 'react';
import { ArrowRight, Banknote, CalendarDays, Check, ClipboardList, MapPin, Scale, Tag, Wrench, MessageSquare } from 'lucide-react';
import { usePickupBooking } from '../../context/PickupBookingContext';
import { useLocation } from '../../context/LocationContext';
import { apiClient, getApiErrorMessage } from '../../lib/api-client';
import { CustomerScrapPhotosSection } from './CustomerScrapPhotosSection';
import styles from './BookingSuccessStep.module.css';

export function BookingSuccessStep({ onGoToPickups, onGoToHome }: { onGoToPickups: (pickup?: unknown) => void; onGoToHome: () => void }) {
  const { state, categories, weightRanges, timeSlots, resetBooking, setConfirmedPickup } = usePickupBooking();
  const { location } = useLocation();
  const pickup = state.confirmedPickup;
  const [tools, setTools] = useState<string[]>(pickup?.preparation?.tools || []);
  const [remarks, setRemarks] = useState<string>(pickup?.preparation?.remarks ?? state.remarks ?? '');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const pending = useRef(false);
  const selectedCategories = categories.filter(c => (pickup?.categories || state.selectedCategoryIds).some((item: string | { _id?: string; id?: string }) => String(typeof item === 'string' ? item : item._id || item.id) === c.id));
  const weight = pickup?.estimatedWeightSnapshot;
  const weightFallback = weightRanges.find(w => w.id === state.selectedWeightRangeId);
  const slot = pickup?.timeSlotSnapshot || timeSlots.find(s => s.id === state.selectedSlotId);
  const address = pickup?.addressSnapshot;
  const date = pickup?.scheduledDate || state.selectedDate;
  const dateObject = date ? new Date(date.length === 10 ? `${date}T12:00:00` : date) : null;
  const formattedDate = dateObject && !Number.isNaN(dateObject.getTime()) ? dateObject.toLocaleDateString('en-IN', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }) : 'Upcoming';
  const payment = pickup?.settlementPreference || state.paymentPreference;
  const save = async () => {
    const id = pickup?._id || pickup?.id;
    if (!id || pending.current) return;
    pending.current = true; setBusy(true); setNotice('');
    try {
      const response = await apiClient.patch(`/customer/pickups/${encodeURIComponent(id)}/preparation`, { tools, remarks });
      if (!response.success) { setNotice(getApiErrorMessage(response.error, 'Could not update details. Please retry.')); return; }
      const saved = { ...pickup, ...(response.data || {}), preparation: { ...pickup.preparation, tools: [...tools], remarks } };
      setConfirmedPickup(saved);
      resetBooking();
      onGoToPickups(saved);
    } catch { setNotice('Could not update details. Your changes are still here; please retry.'); }
    finally { pending.current = false; setBusy(false); }
  };
  return (
    <div className="h-full overflow-y-auto overscroll-contain bg-[#F5F6F5] flex flex-col">
      <div className="flex-1 px-4 py-4 space-y-4 max-w-md mx-auto w-full pb-[calc(7rem+env(safe-area-inset-bottom,0px))]">
        {/* 2.1 Compact Green Confirmation Banner */}
        <div className="w-full rounded-2xl bg-[#1B5E3A] text-white px-4 py-3.5 flex items-center gap-3">
          <span className="w-8 h-8 rounded-full bg-white text-[#1B5E3A] flex items-center justify-center shrink-0">
            <Check className="w-4 h-4 stroke-[3]" aria-hidden />
          </span>
          <p className="text-[14px] font-bold leading-snug">
            Your pickup has been successfully requested!
          </p>
        </div>

        {/* 2.2 Optional Scrap Photo Upload */}
        <CustomerScrapPhotosSection
          key={pickup?._id || pickup?.id || 'no-pickup'}
          pickupId={pickup?._id || pickup?.id}
          pickupStatus={(pickup as { status?: string } | null | undefined)?.status}
          variant="booking-success"
        />

        {/* 2.3 Pickup Requirements */}
        <section className="w-full rounded-2xl border border-[#E4E8E5] bg-[#FEFEFE] p-4 space-y-3">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#E8F3EC] text-[#1B5E3A] flex items-center justify-center shrink-0">
              <Wrench className="w-4 h-4" aria-hidden />
            </div>
            <div>
              <h2 className="text-[15px] font-bold text-[#202B24]">Pickup Requirements</h2>
              <p className="text-[12px] text-[#5B7062]">Let us know if any special tools are needed.</p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            {['Cutting Tools', 'Ladder'].map((tool) => {
              const isSelected = tools.includes(tool);
              return (
                <button
                  type="button"
                  key={tool}
                  disabled={busy}
                  aria-pressed={isSelected}
                  onClick={() =>
                    setTools((current) =>
                      current.includes(tool) ? current.filter((t) => t !== tool) : [...current, tool],
                    )
                  }
                  className={`flex items-center justify-between gap-2 px-3 py-3 rounded-xl border text-left transition-all ${
                    isSelected
                      ? 'bg-[#E8F3EC] border-[#1B5E3A] text-[#1B5E3A]'
                      : 'bg-[#FEFEFE] border-[#E4E8E5] text-[#202B24]'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Wrench className="w-4 h-4 shrink-0" aria-hidden />
                    <span className="text-[13px] font-semibold truncate">{tool}</span>
                  </div>
                  <span
                    className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 ${
                      isSelected ? 'bg-[#1B5E3A] border-[#1B5E3A] text-white' : 'border-[#D1D5DB]'
                    }`}
                  >
                    {isSelected && <Check className="w-3 h-3" aria-hidden />}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* 2.4 Remarks */}
        <section className="w-full rounded-2xl border border-[#E4E8E5] bg-[#FEFEFE] p-4 space-y-2.5">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#E8F3EC] text-[#1B5E3A] flex items-center justify-center shrink-0">
              <MessageSquare className="w-4 h-4" aria-hidden />
            </div>
            <h2 className="text-[15px] font-bold text-[#202B24]">Remarks</h2>
          </div>
          <div className="relative">
            <textarea
              maxLength={300}
              value={remarks}
              disabled={busy}
              onChange={(event) => setRemarks(event.target.value)}
              placeholder="Add any special instructions (optional)..."
              rows={3}
              className="w-full rounded-xl border border-[#E4E8E5] bg-[#FEFEFE] p-3 pb-7 text-[13px] text-[#202B24] placeholder:text-[#74847A] focus:outline-none focus:border-[#1B5E3A] resize-none"
            />
            <span className="absolute bottom-2 right-3 text-[11px] text-[#74847A]">
              {remarks.length}/300
            </span>
          </div>
        </section>

        {notice && (
          <p className="rounded-xl bg-[#E8F3EC] border border-[#1B5E3A]/20 px-3.5 py-2.5 text-[13px] font-medium text-[#1B5E3A]" role="status">
            {notice}
          </p>
        )}

        {/* 2.5 Bottom CTA Buttons */}
        <div className="space-y-2.5 pt-1">
          <button
            type="button"
            disabled={busy || !(pickup?._id || pickup?.id) || (!remarks.trim() && tools.length === 0)}
            onClick={() => void save()}
            className="w-full h-12 rounded-xl bg-[#1B5E3A] hover:bg-[#154A2E] text-white text-[14px] font-bold transition-colors disabled:opacity-60"
          >
            {busy ? 'Updating…' : 'Update Details'}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              const saved = state.confirmedPickup;
              resetBooking();
              onGoToPickups(saved);
            }}
            className="w-full h-12 rounded-xl bg-[#FEFEFE] border border-[#1B5E3A] text-[#1B5E3A] text-[14px] font-bold hover:bg-[#E8F3EC] transition-colors"
          >
            Skip
          </button>
        </div>
      </div>
    </div>
  );
}
