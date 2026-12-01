"use client";

import Image from 'next/image';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Bike,
  CalendarDays,
  Check,
  Clock3,
  Layers3,
  Loader2,
  MapPin,
  Scale,
  X,
} from 'lucide-react';
import { Button, DialogSurface } from '../ui';
import { usePickupBooking, TimeSlotItem, ConfirmedPickupSnapshot } from '../../context/PickupBookingContext';
import { useLocation } from '../../context/LocationContext';
import { apiClient, getApiErrorMessage } from '../../lib/api-client';
import {
  SavedAddress,
  addressIdOf,
  addressLine,
  addressTitle,
  addressToLocation,
  fetchSavedAddresses,
} from '../../lib/address-helpers';
import { buildNextSevenDates, isValidMongoId, optionalProductIdsPayload, resolveSlotForRouteDay } from '../../lib/booking-helpers';
import { PickupAddressSelector } from './PickupAddressSelector';
import styles from './RequestPickupScreen.module.css';
import { BookingRatesQuickView } from './BookingRatesQuickView';
import { AddAddressForm } from '../profile/AddAddressForm';
import { useLocationLayerBack } from '../location/LocationReviewDialog';

interface RequestPickupScreenProps {
  onBack: () => void;
  onSuccess: (pickup: ConfirmedPickupSnapshot) => void;
}

interface AvailabilityDate {
  iso: string;
  label: string;
  dayNum: number;
  monthStr: string;
  weekday: string;
  startTime?: string;
}

interface AvailabilityPayload {
  mode?: 'SLOTS' | 'ROUTE_DAYS';
  routeDaysMode?: { dates?: Array<AvailabilityDate & { windowLabel?: string }> };
  slotsMode?: {
    timeSlots?: Array<{
      _id?: string;
      id?: string;
      displayLabel?: string;
      startTime: string;
      endTime: string;
    }>;
  };
}

type MissingField = 'size' | 'categories' | 'weight' | 'address' | 'date' | 'time';

const MIN_LEAD_MINUTES = 60;
const localIso = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

const missingMessage = (missing: MissingField[]) => {
  const labels: Record<MissingField, string> = {
    size: 'scrap size',
    categories: 'scrap category',
    weight: 'estimated scrap weight',
    address: 'pickup address',
    date: 'pickup date',
    time: 'pickup time',
  };
  const values = missing.map((item) => labels[item]);
  if (values.length === 1) return `Please select a ${values[0]}.`;
  return `Please select ${values.slice(0, -1).join(', ')} and ${values.at(-1)}.`;
};

export const RequestPickupScreen: React.FC<RequestPickupScreenProps> = ({
  onBack,
  onSuccess,
}) => {
  const {
    state,
    categories,
    scrapTypes,
    isScrapTypesLoading,
    scrapTypesError,
    reconciledScrapTypeNotice,
    refreshScrapTypes,
    weightRanges,
    timeSlots,
    isCatalogLoading,
    catalogError,
    catalogIsStale,
    refreshCatalog,
    setPickupSize,
    toggleCategory,
    toggleScrapType,
    toggleProduct,
    setWeightRange,
    setAddressId,
    setDate,
    setSlot,
    loadDefaultPaymentPreference,
  } = usePickupBooking();
  useEffect(() => { void loadDefaultPaymentPreference(); }, [loadDefaultPaymentPreference]);
  const { setLocation } = useLocation();
  const [addresses, setAddresses] = useState<SavedAddress[]>([]);
  const [overlay, setOverlay] = useState<'closed' | 'address' | 'add' | 'rates'>('closed');
  const [pendingAddress, setPendingAddress] = useState<SavedAddress | null>(null);
  const [addHost, setAddHost] = useState<HTMLDivElement | null>(null);
  useLocationLayerBack(overlay !== 'closed', () => setOverlay('closed'));
  const [addressesLoading, setAddressesLoading] = useState(true);
  const [availableDates, setAvailableDates] = useState<AvailabilityDate[]>(buildNextSevenDates());
  const [availabilitySlots, setAvailabilitySlots] = useState<TimeSlotItem[] | null>(null);
  const [availabilityLoading, setAvailabilityLoading] = useState(false);
  const [availabilityError, setAvailabilityError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const submissionPending = useRef(false);
  const [validationMessage, setValidationMessage] = useState('');
  useEffect(() => { if (!validationMessage) return; const timer = setTimeout(() => setValidationMessage(''), 6000); return () => clearTimeout(timer); }, [validationMessage]);
  const sectionRefs = useRef<Record<MissingField, HTMLElement | null>>({
    size: null,
    categories: null,
    weight: null,
    address: null,
    date: null,
    time: null,
  });
  const availableSlots = availabilitySlots ?? timeSlots;

  useEffect(() => { void refreshCatalog(true); }, [refreshCatalog]);

  const selectedAddress = useMemo(
    () => addresses.find((address) => addressIdOf(address) === state.addressId) || null,
    [addresses, state.addressId],
  );

  const selectAddress = useCallback((address: SavedAddress) => {
    setAddressId(addressIdOf(address));
    setLocation(addressToLocation(address));
    setAddresses((current) => {
      const exists = current.some((item) => addressIdOf(item) === addressIdOf(address));
      return exists ? current : [...current, address];
    });
  }, [setAddressId, setLocation]);

  useEffect(() => {
    let active = true;
    fetchSavedAddresses().then((list) => {
      if (!active) return;
      setAddresses(list);
      const initial = list.find((item) => addressIdOf(item) === state.addressId) ||
        list.find((item) => item.isDefault) || list[0];
      if (initial) selectAddress(initial);
      setAddressesLoading(false);
    });
    return () => { active = false; };
    // Existing booking selection is intentionally restored only on first load.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const isSlotBookable = useCallback((iso: string, startTime: string) => {
    if (iso !== localIso(new Date())) return true;
    const [hours, minutes] = startTime.split(':').map(Number);
    const start = new Date();
    start.setHours(hours || 0, minutes || 0, 0, 0);
    return start.getTime() - Date.now() >= MIN_LEAD_MINUTES * 60_000;
  }, []);

  useEffect(() => {
    let active = true;
    async function loadAvailability() {
      if (!isValidMongoId(state.addressId) || !state.selectedWeightRangeId) {
        setAvailableDates(buildNextSevenDates());
        setAvailabilitySlots(null);
        return;
      }
      setAvailabilityLoading(true);
      setAvailabilityError('');
      try {
        const response = await apiClient.getAvailability<AvailabilityPayload>(state.addressId!, state.selectedWeightRangeId);
        if (!active) return;
        if (!response.success || !response.data) {
          setAvailabilityError('Could not load pickup availability. Please try another address.');
          return;
        }
        const payload = response.data;
        if (payload.mode === 'ROUTE_DAYS' && Array.isArray(payload.routeDaysMode?.dates) && payload.routeDaysMode.dates.length) {
          const routeDates: AvailabilityDate[] = payload.routeDaysMode.dates.map((item) => ({
            iso: item.iso,
            label: item.weekday,
            weekday: item.weekday,
            dayNum: item.dayNum,
            monthStr: item.monthStr,
            startTime: item.startTime,
          }));
          setAvailableDates(routeDates);
          const selected = routeDates.find((item) => item.iso === state.selectedDate) || routeDates[0];
          setDate(selected.iso);
          const routeSlot = resolveSlotForRouteDay(timeSlots, selected.startTime, state.selectedSlotId);
          if (routeSlot) setSlot(routeSlot);
          setAvailabilitySlots(null);
          return;
        }
        const rawSlots = Array.isArray(payload.slotsMode?.timeSlots) ? payload.slotsMode.timeSlots : [];
        const slots: TimeSlotItem[] = rawSlots.length ? rawSlots.map((item) => {
          const startTime = item.startTime || '10:00';
          const hour = Number(startTime.split(':')[0]);
          return {
            id: String(item._id || item.id),
            period: hour < 12 ? 'morning' : hour < 16 ? 'afternoon' : 'evening',
            displayLabel: item.displayLabel || `${item.startTime} - ${item.endTime}`,
            startTime: item.startTime,
            endTime: item.endTime,
          };
        }) : timeSlots;
        const dates = buildNextSevenDates().filter((date) => slots.some((slot) => isSlotBookable(date.iso, slot.startTime)));
        setAvailableDates(dates);
        setAvailabilitySlots(slots);
        if (!dates.some((date) => date.iso === state.selectedDate)) setDate(dates[0]?.iso || '');
        const selectedSlot = slots.find((slot) => slot.id === state.selectedSlotId);
        if (!selectedSlot || !isSlotBookable(state.selectedDate, selectedSlot.startTime)) setSlot('');
      } catch {
        if (active) setAvailabilityError('Could not load pickup availability. Please try again.');
      } finally {
        if (active) setAvailabilityLoading(false);
      }
    }
    void loadAvailability();
    return () => { active = false; };
    // Selection setters are stable context actions; including selection values would re-fetch after every tap.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.addressId, state.selectedWeightRangeId, timeSlots, isSlotBookable]);

  const handleDate = (date: AvailabilityDate) => {
    setDate(date.iso);
    if (date.startTime) {
      const routeSlot = resolveSlotForRouteDay(timeSlots, date.startTime, state.selectedSlotId);
      if (routeSlot) setSlot(routeSlot);
    } else {
      const current = availableSlots.find((slot) => slot.id === state.selectedSlotId);
      if (current && !isSlotBookable(date.iso, current.startTime)) setSlot('');
    }
  };

  const validate = () => {
    const missing: MissingField[] = [];
    if (!state.pickupSize) missing.push('size');
    if (!(state.selectedScrapTypes ?? []).length) missing.push('categories');
    if (!state.selectedWeightRangeId) missing.push('weight');
    if (!isValidMongoId(state.addressId)) missing.push('address');
    if (!state.selectedDate) missing.push('date');
    if (!isValidMongoId(state.selectedSlotId)) missing.push('time');
    setValidationMessage(missing.includes('categories') ? 'Please select at least one scrap type.' : missing.length ? missingMessage(missing) : '');
    if (missing.length) {
      sectionRefs.current[missing[0]]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return false;
    }
    return true;
  };

  const submit = async () => {
    if (submissionPending.current || !validate() || submitting) return;
    if (availabilityLoading || availabilityError) {
      setValidationMessage('Please wait for valid pickup availability before submitting.');
      sectionRefs.current.time?.scrollIntoView({ block: 'start', behavior: 'smooth' });
      return;
    }
    const activeCodes = new Set(scrapTypes.map((item) => item.code));
    const sanitizedScrapTypes = Array.from(
      new Set((state.selectedScrapTypes ?? []).filter((code) => activeCodes.size === 0 || activeCodes.has(code))),
    );
    submissionPending.current = true;
    setSubmitting(true);
    try {
      const response = await apiClient.post('/customer/pickups/request', {
        addressId: state.addressId,
        pickupSize: state.pickupSize,
        scheduledDate: state.selectedDate,
        timeSlotId: state.selectedSlotId,
        estimatedWeightRangeId: state.selectedWeightRangeId,
        selectedScrapTypes: sanitizedScrapTypes,
        settlementPreference: state.paymentPreference,
        upiId: state.paymentPreference === 'UPI' ? state.upiId?.trim() : undefined,
        donationRecipientId: state.paymentPreference === 'DONATE' ? state.donationRecipientId : undefined,
        remarks: state.remarks?.trim() || undefined,
        photoUrls: state.photoUrls?.length ? state.photoUrls : undefined,
      });
      if (response.success && response.data) onSuccess(response.data);
      else {
        const msg = getApiErrorMessage(response.error, 'Unable to complete your pickup request.');
        if (/scrap types are unavailable/i.test(msg)) {
          await refreshScrapTypes();
        }
        setValidationMessage(msg);
      }
    } catch (error: unknown) {
      setValidationMessage(error instanceof Error ? error.message : 'Unable to complete your pickup request.');
    } finally {
      submissionPending.current = false;
      setSubmitting(false);
    }
  };

  const openAddresses = () => { setPendingAddress(selectedAddress); setOverlay('address'); };

  return (
    <div className={styles.screen}>
      <header className={styles.header}>
        <button type="button" onClick={onBack} className={styles.back} aria-label="Back">
          <ArrowLeft aria-hidden />
        </button>
        <h1>Schedule Pickup</h1>
        <span aria-hidden className={styles.headerSpacer} />
      </header>

      <div className={styles.scrollArea} style={overlay !== 'closed' ? { overflow: 'hidden' } : undefined} inert={overlay !== 'closed'}>
        {validationMessage && (
          <div className={styles.toast} role="alert">
            <AlertTriangle aria-hidden />
            <span>{validationMessage}</span>
          </div>
        )}

        <section ref={(node) => { sectionRefs.current.size = node; }} className={styles.section}>
          <div className={styles.sectionHeading}><Bike aria-hidden /><div><h2>Pickup Size</h2><p>Choose a vehicle size for your scrap</p></div></div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              aria-pressed={state.pickupSize === 'SMALL'}
              onClick={() => setPickupSize('SMALL')}
              className={`relative flex items-center gap-3 p-3.5 rounded-2xl border text-left transition-all ${
                state.pickupSize === 'SMALL'
                  ? 'bg-[#E8F3EC] border-[#1B5E3A]'
                  : 'bg-[#FEFEFE] border-[#E4E8E5] hover:border-[#1B5E3A]/40'
              }`}
            >
              {state.pickupSize === 'SMALL' && (
                <span className="absolute top-2.5 right-2.5 w-5 h-5 rounded-full bg-[#1B5E3A] text-white flex items-center justify-center" aria-hidden="true">
                  <Check className="w-3 h-3" />
                </span>
              )}
              <div className="w-16 h-16 shrink-0 rounded-xl overflow-hidden bg-[#F5F6F5] flex items-center justify-center">
                <Image src="/illustrations/small-pickup-scooty.jpg" alt="Small Pickup" width={64} height={64} className="w-full h-full object-contain" />
              </div>
              <div className="min-w-0 pr-5">
                <strong className="block text-[15px] font-bold text-[#202B24]">Small Pickup</strong>
                <small className="block text-[12px] text-[#5B7062] mt-0.5 leading-snug">For everyday household scrap.</small>
              </div>
            </button>

            <button
              type="button"
              aria-pressed={state.pickupSize === 'LARGE'}
              onClick={() => setPickupSize('LARGE')}
              className={`relative flex items-center gap-3 p-3.5 rounded-2xl border text-left transition-all ${
                state.pickupSize === 'LARGE'
                  ? 'bg-[#E8F3EC] border-[#1B5E3A]'
                  : 'bg-[#FEFEFE] border-[#E4E8E5] hover:border-[#1B5E3A]/40'
              }`}
            >
              {state.pickupSize === 'LARGE' && (
                <span className="absolute top-2.5 right-2.5 w-5 h-5 rounded-full bg-[#1B5E3A] text-white flex items-center justify-center" aria-hidden="true">
                  <Check className="w-3 h-3" />
                </span>
              )}
              <div className="w-16 h-16 shrink-0 rounded-xl overflow-hidden bg-[#F5F6F5] flex items-center justify-center">
                <Image src="/illustrations/large-pickup-auto.png" alt="Large Pickup" width={64} height={64} className="w-full h-full object-contain" />
              </div>
              <div className="min-w-0 pr-5">
                <strong className="block text-[15px] font-bold text-[#202B24]">Large Pickup</strong>
                <small className="block text-[12px] text-[#5B7062] mt-0.5 leading-snug">For bulky scrap and larger quantities.</small>
              </div>
            </button>
          </div>
        </section>

        <section ref={(node) => { sectionRefs.current.categories = node; }} className={styles.section}>
          <div className={styles.headingRow}>
            <div className={styles.sectionHeading}>
              <Layers3 aria-hidden />
              <div>
                <h2>Select Scrap Types</h2>
                <p>What kind of scrap do you have?</p>
              </div>
            </div>
            <button type="button" className={styles.ratesLink} onClick={() => setOverlay('rates')}>Scrap Rates</button>
          </div>
          {reconciledScrapTypeNotice && (
            <p className="mb-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900" role="status">
              {reconciledScrapTypeNotice}
            </p>
          )}
          {isScrapTypesLoading && scrapTypes.length === 0 ? (
            <div className={styles.loading}><Loader2 className="animate-spin" /> Loading scrap types…</div>
          ) : scrapTypesError && scrapTypes.length === 0 ? (
            <button type="button" onClick={() => void refreshScrapTypes()} className={styles.catalogError}>
              {scrapTypesError} Retry
            </button>
          ) : scrapTypes.length === 0 ? (
            <p className="text-xs text-[#5B7062] py-2">No scrap types are currently available for booking.</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {scrapTypes.map((item) => {
                const selected = (state.selectedScrapTypes ?? []).includes(item.code);
                return (
                  <button
                    key={item.id || item.code}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => toggleScrapType(item.code)}
                    className={`inline-flex items-center gap-2 px-3 py-2 rounded-xl border text-[13px] font-semibold transition-all ${
                      selected
                        ? 'bg-[#E8F3EC] border-[#1B5E3A] text-[#1B5E3A]'
                        : 'bg-[#FEFEFE] border-[#E4E8E5] text-[#202B24] hover:border-[#1B5E3A]/40'
                    }`}
                  >
                    {item.imageUrl ? (
                      <img src={item.imageUrl} alt="" className="w-5 h-5 object-contain shrink-0" />
                    ) : (
                      <span className="text-base leading-none shrink-0" aria-hidden="true">{item.fallbackEmoji || '♻️'}</span>
                    )}
                    <span className="whitespace-nowrap">{item.name}</span>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        <section ref={(node) => { sectionRefs.current.weight = node; }} className={styles.section}>
          <div className={styles.sectionHeading}><Scale aria-hidden /><div><h2>Estimated Weight</h2><p>Approximately how much scrap do you have?</p></div></div>
          {(() => {
            const labels = ['0–10 kg', '10–20 kg', '20–30 kg', '30–50 kg', '50–200 kg', '200 kg & above'];
            const mapped = labels.map((label, idx) => ({
              label,
              id: weightRanges[idx]?.id || label,
            }));
            return (
              <div className="space-y-2">
                <div className="grid grid-cols-4 gap-2">
                  {mapped.slice(0, 4).map((range) => {
                    const active = state.selectedWeightRangeId === range.id;
                    return (
                      <button
                        key={range.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setWeightRange(range.id)}
                        className={`h-10 px-2 rounded-xl border text-[12px] font-semibold whitespace-nowrap transition-all ${
                          active
                            ? 'bg-[#E8F3EC] border-[#1B5E3A] text-[#1B5E3A]'
                            : 'bg-[#FEFEFE] border-[#E4E8E5] text-[#202B24]'
                        }`}
                      >
                        {range.label}
                      </button>
                    );
                  })}
                </div>
                <div className="flex gap-2">
                  {mapped.slice(4, 6).map((range) => {
                    const active = state.selectedWeightRangeId === range.id;
                    return (
                      <button
                        key={range.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setWeightRange(range.id)}
                        className={`h-10 px-4 rounded-xl border text-[12px] font-semibold whitespace-nowrap transition-all ${
                          active
                            ? 'bg-[#E8F3EC] border-[#1B5E3A] text-[#1B5E3A]'
                            : 'bg-[#FEFEFE] border-[#E4E8E5] text-[#202B24]'
                        }`}
                      >
                        {range.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })()}
        </section>

        <section ref={(node) => { sectionRefs.current.address = node; }} className={styles.section}>
          <div className={styles.headingRow}>
            <div className={styles.sectionHeading}><MapPin aria-hidden /><div><h2>Address</h2></div></div>
            <button type="button" onClick={() => openAddresses()} className={styles.changeAddress}>{selectedAddress ? 'Change' : 'Select Address'}</button>
          </div>
          {addressesLoading ? <div className={styles.addressSkeleton} /> : selectedAddress ? (
            <div className={styles.addressCard}><span className={styles.addressPin}><MapPin /></span><div><strong>{addressTitle(selectedAddress)}</strong>{selectedAddress.isDefault && <span className={styles.primary}>PRIMARY</span>}<p>{addressLine(selectedAddress)}, {selectedAddress.city}, {selectedAddress.state} {selectedAddress.pincode}</p></div></div>
          ) : <button type="button" className={styles.emptyAddress} onClick={() => openAddresses()}>Select a valid pickup address to continue</button>}
        </section>

        <section ref={(node) => { sectionRefs.current.date = node; }} className={`${styles.section} ${styles.dateSection}`}>
          <div className={styles.headingRow}>
            <div className={styles.sectionHeading}><CalendarDays aria-hidden /><div><h2>Date</h2></div></div>
          </div>
          <div className={styles.dateStrip}>
            {availableDates.map((date) => <button type="button" key={date.iso} aria-pressed={state.selectedDate === date.iso} onClick={() => handleDate(date)} className={`${styles.dateCard} ${state.selectedDate === date.iso ? styles.activeDate : ''}`}><span>{date.weekday}</span><strong>{date.dayNum}</strong><small>{date.monthStr}</small></button>)}
          </div>
        </section>

        <section ref={(node) => { sectionRefs.current.time = node; }} className={styles.section}>
          <div className={styles.sectionHeading}><Clock3 aria-hidden /><div><h2>Time</h2></div></div>
          {availabilityLoading ? <div className={styles.loading}><Loader2 className="animate-spin" /> Loading available slots…</div> : availabilityError ? <p className={styles.availabilityError}>{availabilityError}</p> : (
            <div className={styles.slotGrid}>{availableSlots.map((slot) => {
              const disabled = !state.selectedDate || !isSlotBookable(state.selectedDate, slot.startTime);
              const selected = state.selectedSlotId === slot.id;
              return <button type="button" key={slot.id} disabled={disabled} aria-pressed={selected} onClick={() => setSlot(slot.id)} className={`${styles.slot} ${selected ? styles.activeSlot : ''}`}>{slot.displayLabel}</button>;
            })}</div>
          )}
        </section>
      </div>

      <footer className={styles.footer}>
        <button type="button" onClick={() => void submit()} disabled={submitting} className={styles.submit}>
          {submitting ? <><Loader2 className="animate-spin" /> Completing Pickup…</> : <>Complete Pickup <ArrowRight /></>}
        </button>
      </footer>

      {overlay !== 'closed' && (
        <div className={styles.modalBackdrop} onClick={() => setOverlay('closed')}>
          <DialogSurface key={overlay} onClose={() => setOverlay('closed')} label={overlay === 'rates' ? 'Scrap Rates' : overlay === 'add' ? 'Add New Address' : 'Select Pickup Address'} className={styles.modal} onClick={(event) => event.stopPropagation()}>
            <div className={styles.modalHeader}><div><h2>{overlay === 'rates' ? 'Scrap Rates' : overlay === 'add' ? 'Add New Address' : 'Select Pickup Address'}</h2>{overlay === 'rates' && <p>Explore current scrap prices by category.</p>}</div><Button onClick={() => setOverlay('closed')} aria-label="Close"><X /></Button></div>
            {overlay === 'rates' ? <BookingRatesQuickView /> : overlay === 'address' ? <>
              <PickupAddressSelector selectedId={pendingAddress ? addressIdOf(pendingAddress) : state.addressId} onSelect={setPendingAddress} onAddNew={() => setOverlay('add')} />
              <button type="button" disabled={!pendingAddress} className={styles.done} onClick={() => { if (pendingAddress) selectAddress(pendingAddress); setOverlay('closed'); }}>Use Selected Address</button>
            </> : <div ref={setAddHost}><AddAddressForm portalContainer={addHost} hideTitle onCancel={() => setOverlay('address')} onSaved={(address) => { setPendingAddress(address); setAddresses((items) => [...items.filter((item) => addressIdOf(item) !== addressIdOf(address)), address]); setOverlay('address'); }} /></div>}
          </DialogSurface>
        </div>
      )}
    </div>
  );
};
