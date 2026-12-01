'use client';

import React, { useState, useMemo } from 'react';
import { Calendar, Clock, X, Check } from 'lucide-react';
import { usePickupBooking, type TimeSlotItem } from '../../context/PickupBookingContext';

interface RescheduleModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentScheduledDate: string;
  currentTimeSlot: string;
  onReschedule: (scheduledDate: string, timeSlot: string) => Promise<void>;
}

const getUpcomingDates = (days = 7) => {
  const result: { dateStr: string; dayShort: string; dayNum: string; monthShort: string; label: string }[] = [];
  const today = new Date();
  for (let i = 0; i < days; i++) {
    const d = new Date(today);
    d.setDate(today.getDate() + i);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const dateStr = `${yyyy}-${mm}-${dd}`;
    const dayShort = i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : d.toLocaleDateString('en-IN', { weekday: 'short' });
    const dayNum = String(d.getDate());
    const monthShort = d.toLocaleDateString('en-IN', { month: 'short' });
    const label = d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
    result.push({ dateStr, dayShort, dayNum, monthShort, label });
  }
  return result;
};

export function RescheduleModal({
  isOpen,
  onClose,
  currentScheduledDate,
  currentTimeSlot,
  onReschedule,
}: RescheduleModalProps) {
  const { timeSlots } = usePickupBooking();
  const [selectedDate, setSelectedDate] = useState(currentScheduledDate);
  const currentSlotId = timeSlots.find((slot: TimeSlotItem) => slot.id === currentTimeSlot || slot.displayLabel === currentTimeSlot)?.id || currentTimeSlot;
  const [selectedSlot, setSelectedSlot] = useState(currentSlotId);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const upcomingDates = useMemo(() => getUpcomingDates(7), []);

  if (!isOpen) return null;

  const isSameAsCurrent = selectedDate === currentScheduledDate && selectedSlot === currentSlotId;
  const selectedDateMeta = upcomingDates.find((d) => d.dateStr === selectedDate);
  const selectedSlotMeta = timeSlots.find((s: TimeSlotItem) => (s.displayLabel || s.id) === selectedSlot);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDate || !selectedSlot) {
      setError('Please select both a date and time slot.');
      return;
    }
    if (isSameAsCurrent) {
      onClose();
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await onReschedule(selectedDate, selectedSlot);
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to reschedule pickup. Please try again.');
    } finally {
      setSubmitting(false);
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
        {/* Drag Handle */}
        <div className="flex justify-center pt-3 pb-1 sm:hidden">
          <div className="w-10 h-1 rounded-full bg-[#DCE7DF]" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between px-5 pt-3 pb-3 border-b border-[#EAF4EC]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-[#EAF4EC] flex items-center justify-center text-[#1B5E3A]">
              <Calendar className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-[16px] font-bold text-[#202B24] leading-tight">Reschedule pickup</h3>
              <p className="text-[12px] text-[#5B7062]">Choose a nearby date and time slot</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close reschedule sheet"
            className="p-1.5 rounded-full text-[#74847A] hover:bg-[#EAF4EC] hover:text-[#202B24] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {/* Horizontal Nearby Date Strip */}
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-[#5B7062] mb-2">
              Select date
            </label>
            <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
              {upcomingDates.map((d) => {
                const isSelected = selectedDate === d.dateStr;
                return (
                  <button
                    key={d.dateStr}
                    type="button"
                    onClick={() => {
                      setSelectedDate(d.dateStr);
                      setError(null);
                    }}
                    className={`shrink-0 min-w-[72px] px-3 py-2.5 rounded-xl border text-center transition-all ${
                      isSelected
                        ? 'bg-[#1B5E3A] border-[#1B5E3A] text-[#FEFEFE] shadow-sm'
                        : 'bg-[#FEFEFE] border-[#DCE7DF] text-[#202B24] hover:border-[#1B5E3A]/40'
                    }`}
                  >
                    <p className={`text-[10px] font-semibold uppercase tracking-wide ${isSelected ? 'text-[#EAF4EC]' : 'text-[#74847A]'}`}>
                      {d.dayShort}
                    </p>
                    <p className="text-[15px] font-bold leading-tight mt-0.5">{d.dayNum}</p>
                    <p className={`text-[10px] font-medium ${isSelected ? 'text-[#EAF4EC]' : 'text-[#5B7062]'}`}>
                      {d.monthShort}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2-Column Time Slot Grid */}
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-[#5B7062] mb-2">
              Select time slot
            </label>
            <div className="grid grid-cols-2 gap-2">
              {timeSlots.map((slot: TimeSlotItem) => {
                const slotValue = slot.id;
                const isSelected = selectedSlot === slotValue;
                return (
                  <button
                    key={slot.id}
                    type="button"
                    onClick={() => {
                      setSelectedSlot(slotValue);
                      setError(null);
                    }}
                    className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border text-left transition-all ${
                      isSelected
                        ? 'bg-[#EAF4EC] border-[#1B5E3A] text-[#1B5E3A]'
                        : 'bg-[#FEFEFE] border-[#DCE7DF] text-[#202B24] hover:border-[#1B5E3A]/40'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Clock className={`w-3.5 h-3.5 shrink-0 ${isSelected ? 'text-[#1B5E3A]' : 'text-[#74847A]'}`} />
                      <span className="text-[12px] font-semibold truncate">{slot.displayLabel}</span>
                    </div>
                    {isSelected && <Check className="w-3.5 h-3.5 shrink-0 text-[#1B5E3A]" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Selected Slot Summary */}
          <div className="rounded-xl bg-[#F6F8F6] border border-[#DCE7DF] px-3.5 py-2.5 flex items-center justify-between gap-2">
            <span className="text-[12px] text-[#5B7062]">New slot</span>
            <span className="text-[12px] font-semibold text-[#202B24] text-right">
              {selectedDateMeta?.label || selectedDate} • {selectedSlotMeta?.displayLabel || selectedSlot}
            </span>
          </div>

          {error && (
            <p className="text-[12px] text-red-700 bg-red-50 border border-red-200 px-3 py-2 rounded-xl">
              {error}
            </p>
          )}

          {/* Confirm Action */}
          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 rounded-xl bg-[#1B5E3A] hover:bg-[#154A2E] text-[#FEFEFE] text-[14px] font-bold transition-colors disabled:opacity-60"
          >
            {submitting ? 'Rescheduling...' : isSameAsCurrent ? 'Keep current slot' : 'Confirm reschedule'}
          </button>
        </form>
      </div>
    </div>
  );
}
