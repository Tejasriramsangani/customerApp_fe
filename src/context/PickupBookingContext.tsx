"use client";

import React, { createContext, useContext, useState, useEffect, useCallback, useRef, useMemo, useSyncExternalStore } from 'react';
import { apiClient, getApiErrorMessage } from '../lib/api-client';

export interface ScrapProductItem {
  id: string;
  name: string;
  code?: string;
  description: string;
  ratePerKg: number;
  ratePerKgPaise: number;
  imageUrl: string | null;
  emoji: string;
  hasPublishedRate: boolean;
  isSyntheticTestRate?: boolean;
  pricingModel: 'FIXED_PER_KG' | 'FIXED_PER_PIECE' | 'RANGE_PER_PIECE';
  unit: 'KG' | 'PCS';
  ratePerPiecePaise?: number | null;
  minimumPerPiecePaise?: number | null;
  maximumPerPiecePaise?: number | null;
  indicativeMinPerKgPaise?: number | null;
  indicativeMaxPerKgPaise?: number | null;
}

export interface ScrapCategoryItem {
  id: string;
  name: string;
  code: string;
  emoji: string;
  iconUrl: string | null;
  description: string;
  /** Lowest live customer rate (margin already applied) in rupees/kg, null if unpriced. */
  startingRatePerKg: number | null;
  startingRatePerKgPaise: number | null;
  /** Enabled products with a live rate, e.g. for "Iron · Copper · Brass" hints. */
  products: ScrapProductItem[];
}

export interface WeightRangeItem {
  id: string;
  label: string;
  description: string;
  bags: string;
  minKg: number;
  maxKg: number;
  isBulk: boolean;
}

export interface TimeSlotItem {
  id: string;
  period: 'morning' | 'afternoon' | 'evening';
  displayLabel: string;
  startTime: string;
  endTime: string;
}

export interface ConfirmedPickupSnapshot {
  _id?: string;
  id?: string;
  pickupCode?: string;
  categories?: Array<string | { _id?: string; id?: string }>;
  estimatedWeightSnapshot?: { displayLabel?: string; description?: string };
  timeSlotSnapshot?: Partial<TimeSlotItem>;
  addressSnapshot?: { houseNumber?: string; line1?: string; line2?: string; city?: string; state?: string; pincode?: string };
  scheduledDate?: string;
  settlementPreference?: 'CASH' | 'UPI' | 'DONATE';
  preparation?: { tools?: string[]; remarks?: string };
}

interface CatalogRateResponse {
  isSyntheticTestRate?: boolean;
  pricingModel?: ScrapProductItem['pricingModel'];
  ratePerKgPaise?: number | null;
  ratePerKgRupees?: number | string | null;
  ratePerPiecePaise?: number | null;
  minimumPerPiecePaise?: number | null;
  maximumPerPiecePaise?: number | null;
  indicativeMinPerKgPaise?: number | null;
  indicativeMaxPerKgPaise?: number | null;
}

interface CatalogProductResponse {
  _id?: string;
  id?: string;
  name?: string;
  code?: string;
  description?: string;
  imageUrl?: string | null;
  emoji?: string;
  pricingModel?: ScrapProductItem['pricingModel'];
  activeRate?: CatalogRateResponse | null;
}

interface CatalogCategoryResponse {
  _id?: string;
  id?: string;
  name?: string;
  code?: string;
  emoji?: string;
  iconUrl?: string | null;
  description?: string;
  startingRatePerKgPaise?: number | null;
  startingRatePerKgRupees?: number | null;
  products?: CatalogProductResponse[];
}

interface WeightRangeResponse {
  _id?: string;
  id?: string;
  minGrams?: number;
  maxGrams?: number;
  minKg?: number;
  maxKg?: number;
  isBulk?: boolean;
  displayLabel?: string;
  name?: string;
}

interface WeightRangeEnvelope {
  bulkLimitKg?: number;
  ranges?: WeightRangeResponse[];
  data?: WeightRangeResponse[];
}

interface SlotResponse {
  _id?: string;
  id?: string;
  startTime?: string;
  endTime?: string;
  displayLabel?: string;
}

export interface BookingState {
  step: 1 | 2 | 3 | 4 | 5;
  selectedCategoryIds: string[];
  selectedScrapTypes: string[];
  selectedProductIds: string[];
  selectedWeightRangeId: string;
  selectedDate: string; // YYYY-MM-DD
  selectedSlotId: string;
  paymentPreference: 'CASH' | 'UPI' | 'DONATE';
  upiId?: string;
  donationRecipientId?: string;
  addressId?: string;
  remarks?: string;
  /** Optional photos of the scrap (Cloudinary links), sent with the booking. */
  photoUrls?: string[];
  confirmedPickup?: ConfirmedPickupSnapshot | null;
  pickupSize: '' | 'SMALL' | 'LARGE';
}

export interface CustomerScrapTypeItem {
  id: string;
  code: string;
  name: string;
  imageUrl?: string | null;
  fallbackEmoji?: string;
  displayOrder: number;
}

interface PickupBookingContextType {
  state: BookingState;
  categories: ScrapCategoryItem[];
  scrapTypes: CustomerScrapTypeItem[];
  isScrapTypesLoading: boolean;
  scrapTypesError: string;
  reconciledScrapTypeNotice: string;
  refreshScrapTypes: () => Promise<void>;
  weightRanges: WeightRangeItem[];
  bulkLimitKg: number;
  timeSlots: TimeSlotItem[];
  isCatalogLoading: boolean;
  catalogError: string;
  catalogIsStale: boolean;
  catalogUpdatedAt: number | null;
  refreshCatalog: (force?: boolean) => Promise<void>;
  setStep: (step: 1 | 2 | 3 | 4 | 5) => void;
  selectProductForBooking: (productId: string, categoryId?: string) => boolean;
  toggleCategory: (categoryId: string) => void;
  toggleScrapType: (scrapTypeId: string) => void;
  toggleProduct: (productId: string, categoryId: string) => void;
  setWeightRange: (rangeId: string) => void;
  setDate: (date: string) => void;
  setSlot: (slotId: string) => void;
  setAddressId: (addressId: string) => void;
  setPaymentPreference: (pref: 'CASH' | 'UPI' | 'DONATE') => void;
  loadDefaultPaymentPreference: () => Promise<void>;
  setUpiId: (upiId: string) => void;
  setDonationRecipientId: (recipientId: string) => void;
  setRemarks: (remarks: string) => void;
  setPhotoUrls: (urls: string[]) => void;
  setConfirmedPickup: (pickup: ConfirmedPickupSnapshot | null) => void;
  setPickupSize: (size: '' | 'SMALL' | 'LARGE') => void;
  resetBooking: () => void;
}

const getTomorrowDate = () => {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return d.toISOString().split('T')[0];
};

const bagHintForRange = (minGrams: number, maxGrams: number): string => {
  const maxKg = maxGrams / 1000;
  if (maxKg <= 10) return '1–2 bags';
  if (maxKg <= 20) return '2–3 bags';
  if (maxKg <= 30) return '4–5 bags';
  if (maxKg <= 50) return 'Multiple boxes';
  return 'Truck / bulk load';
};

const descriptionForRange = (minGrams: number, maxGrams: number): string => {
  const maxKg = maxGrams / 1000;
  if (maxKg <= 10) return 'Small amount';
  if (maxKg <= 20) return 'A few bags';
  if (maxKg <= 30) return 'Medium amount';
  if (maxKg <= 50) return 'Large amount';
  return 'Bulk amount';
};

const initialState: BookingState = {
  step: 1,
  selectedCategoryIds: [],
  selectedScrapTypes: [],
  selectedProductIds: [],
  selectedWeightRangeId: '',
  selectedDate: getTomorrowDate(),
  selectedSlotId: '',
  paymentPreference: 'CASH',
  remarks: '',
  photoUrls: [],
  confirmedPickup: null,
  pickupSize: '',
};

const PickupBookingContext = createContext<PickupBookingContextType | undefined>(undefined);

const CATALOG_CACHE_KEY = 'aslikaata_customer_catalog_v1';
const CATALOG_CACHE_EVENT = 'aslikaata:customer-catalog-cache-changed';
const CATALOG_REFRESH_DEDUPE_MS = 30_000;
const subscribeCatalogCache = (onChange: () => void) => {
  if (typeof window === 'undefined') return () => undefined;
  window.addEventListener(CATALOG_CACHE_EVENT, onChange);
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener(CATALOG_CACHE_EVENT, onChange);
    window.removeEventListener('storage', onChange);
  };
};
const getCatalogCacheSnapshot = () => typeof window === 'undefined' ? '' : localStorage.getItem(CATALOG_CACHE_KEY) || '';
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const normalizeCachedProduct = (value: unknown, fallbackEmoji: string): ScrapProductItem | null => {
  if (!isRecord(value) || typeof value.id !== 'string' || typeof value.name !== 'string') return null;
  const pricingModel = value.pricingModel === 'FIXED_PER_PIECE' || value.pricingModel === 'RANGE_PER_PIECE'
    ? value.pricingModel
    : 'FIXED_PER_KG';
  const unit = pricingModel === 'FIXED_PER_KG' ? 'KG' : 'PCS';
  const ratePerKgPaise = typeof value.ratePerKgPaise === 'number'
    ? value.ratePerKgPaise
    : typeof value.ratePerKg === 'number' ? Math.round(value.ratePerKg * 100) : 0;
  const ratePerPiecePaise = typeof value.ratePerPiecePaise === 'number' ? value.ratePerPiecePaise : null;
  const minimumPerPiecePaise = typeof value.minimumPerPiecePaise === 'number' ? value.minimumPerPiecePaise : null;
  const maximumPerPiecePaise = typeof value.maximumPerPiecePaise === 'number' ? value.maximumPerPiecePaise : null;
  const normalizedHasPublishedRate = unit === 'KG'
    ? ratePerKgPaise > 0
    : pricingModel === 'FIXED_PER_PIECE'
      ? ratePerPiecePaise != null && ratePerPiecePaise > 0
      : minimumPerPiecePaise != null && maximumPerPiecePaise != null && minimumPerPiecePaise > 0 && maximumPerPiecePaise >= minimumPerPiecePaise;
  return {
    id: value.id,
    name: value.name,
    code: typeof value.code === 'string' ? value.code : undefined,
    description: typeof value.description === 'string' ? value.description : value.name,
    ratePerKgPaise,
    ratePerKg: typeof value.ratePerKg === 'number' ? value.ratePerKg : ratePerKgPaise / 100,
    imageUrl: typeof value.imageUrl === 'string' ? value.imageUrl : null,
    emoji: typeof value.emoji === 'string' ? value.emoji : fallbackEmoji,
    hasPublishedRate: typeof value.hasPublishedRate === 'boolean' ? value.hasPublishedRate && normalizedHasPublishedRate : normalizedHasPublishedRate,
    pricingModel,
    unit,
    ratePerPiecePaise,
    minimumPerPiecePaise,
    maximumPerPiecePaise,
  };
};
const normalizeCachedCategory = (value: unknown): ScrapCategoryItem | null => {
  if (!isRecord(value) || typeof value.id !== 'string' || typeof value.name !== 'string') return null;
  const emoji = typeof value.emoji === 'string' ? value.emoji : '♻️';
  const products = Array.isArray(value.products)
    ? value.products.flatMap((product) => {
        const normalized = normalizeCachedProduct(product, emoji);
        return normalized ? [normalized] : [];
      })
    : [];
  if (!products.length) return null;
  const startingRatePerKgPaise = typeof value.startingRatePerKgPaise === 'number'
    ? value.startingRatePerKgPaise
    : typeof value.startingRatePerKg === 'number' ? Math.round(value.startingRatePerKg * 100) : null;
  return {
    id: value.id,
    name: value.name,
    code: typeof value.code === 'string' ? value.code : '',
    emoji,
    iconUrl: typeof value.iconUrl === 'string' ? value.iconUrl : null,
    description: typeof value.description === 'string' ? value.description : products.slice(0, 3).map((product) => product.name).join(' · '),
    startingRatePerKg: startingRatePerKgPaise == null ? null : startingRatePerKgPaise / 100,
    startingRatePerKgPaise,
    products,
  };
};
const parseCatalogCache = (raw: string): { categories: ScrapCategoryItem[]; updatedAt: number } | null => {
  if (!raw) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (!isRecord(value) || !Array.isArray(value.categories) ||
        typeof value.updatedAt !== 'number' || !Number.isFinite(value.updatedAt)) return null;
    const categories = value.categories.flatMap((category) => {
      const normalized = normalizeCachedCategory(category);
      return normalized ? [normalized] : [];
    });
    return categories.length ? { categories, updatedAt: value.updatedAt } : null;
  } catch {
    return null;
  }
};

export function PickupBookingProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<BookingState>(initialState);
  const defaultPaymentRef = useRef<{ method: BookingState['paymentPreference']; upiId?: string }>({ method: 'CASH' });
  const loadDefaultPaymentPreference = useCallback(async () => {
    const result = await apiClient.get<{ method: BookingState['paymentPreference']; upiId?: string | null }>('/customer/payment-preference');
    if (!result.success || !result.data || !['CASH', 'UPI', 'DONATE'].includes(result.data.method)) return;
    const preference = { method: result.data.method, upiId: result.data.upiId || undefined };
    defaultPaymentRef.current = preference;
    setState(previous => previous.step === 1 && !previous.selectedProductIds.length && !previous.selectedCategoryIds.length
      ? { ...previous, paymentPreference: preference.method, upiId: preference.upiId }
      : previous);
  }, []);
  const catalogCacheRaw = useSyncExternalStore(subscribeCatalogCache, getCatalogCacheSnapshot, () => '');
  const cachedCatalogSnapshot = useMemo(() => parseCatalogCache(catalogCacheRaw), [catalogCacheRaw]);
  const cachedCatalogRef = useRef<{ categories: ScrapCategoryItem[]; updatedAt: number } | null>(cachedCatalogSnapshot);
  const categories = useMemo(() => cachedCatalogSnapshot?.categories ?? [], [cachedCatalogSnapshot]);
  const [weightRanges, setWeightRanges] = useState<WeightRangeItem[]>([]);
  const [bulkLimitKg, setBulkLimitKg] = useState(50);
  const [timeSlots, setTimeSlots] = useState<TimeSlotItem[]>([]);
  const [isCatalogLoading, setIsCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState('');
  const [scrapTypes, setScrapTypes] = useState<CustomerScrapTypeItem[]>([]);
  const [isScrapTypesLoading, setIsScrapTypesLoading] = useState(true);
  const [scrapTypesError, setScrapTypesError] = useState('');
  const [reconciledScrapTypeNotice, setReconciledScrapTypeNotice] = useState('');

  const refreshScrapTypes = useCallback(async () => {
    setIsScrapTypesLoading(true);
    setScrapTypesError('');
    try {
      const res = await apiClient.get<CustomerScrapTypeItem[]>('/catalog/scrap-types');
      if (!res.success || !Array.isArray(res.data)) {
        setScrapTypesError(getApiErrorMessage(res.error, 'Scrap types could not be loaded.'));
        return;
      }
      const activeList = res.data;
      setScrapTypes(activeList);
      const validCodes = new Set(activeList.map((item) => item.code));
      setState((prev) => {
        const current = prev.selectedScrapTypes ?? [];
        const filtered = current.filter((code) => validCodes.has(code));
        if (filtered.length !== current.length) {
          setReconciledScrapTypeNotice(
            'Some previously selected scrap types are no longer available and were removed.',
          );
          return { ...prev, selectedScrapTypes: filtered };
        }
        return prev;
      });
    } catch {
      setScrapTypesError('Scrap types could not be loaded.');
    } finally {
      setIsScrapTypesLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshScrapTypes();
  }, [refreshScrapTypes]);
  const [catalogIsStale, setCatalogIsStale] = useState(true);
  const [catalogUpdatedAt, setCatalogUpdatedAt] = useState<number | null>(cachedCatalogSnapshot?.updatedAt ?? null);
  const effectiveCatalogUpdatedAt = catalogUpdatedAt ?? cachedCatalogSnapshot?.updatedAt ?? null;
  const refreshRunningRef = useRef(false);
  const lastCatalogNetworkRef = useRef(0);

  const refreshCatalog = useCallback(async (force = false) => {
    if (refreshRunningRef.current) return;
    if (!force && Date.now() - lastCatalogNetworkRef.current < CATALOG_REFRESH_DEDUPE_MS) return;
    refreshRunningRef.current = true;
    setIsCatalogLoading(true);
    setCatalogError('');
    try {
      const [catRes, weightRes, slotRes] = await Promise.all([
        // Full catalog = only admin-enabled categories/products, with live margin-inclusive rates.
        apiClient.request<CatalogCategoryResponse[]>('/catalog', { method: 'GET', cache: 'no-store' }),
        apiClient.get<WeightRangeResponse[] | WeightRangeEnvelope>('/catalog/weight-ranges'),
        apiClient.get<SlotResponse[]>('/catalog/slots'),
      ]);

      if (catRes.success && Array.isArray(catRes.data)) {
        const mappedCats: ScrapCategoryItem[] = catRes.data.map((c): ScrapCategoryItem => {
          const products: ScrapProductItem[] = (Array.isArray(c.products) ? c.products : [])
            .map((p) => {
              const activeRate = p.activeRate ?? {};
              const pricingModel = p.pricingModel || activeRate.pricingModel || 'FIXED_PER_KG';
              const ratePerKgPaise = Number(
                activeRate.ratePerKgPaise ??
                Math.round(Number(activeRate.ratePerKgRupees ?? 0) * 100),
              );
              const ratePerKg = Number(
                activeRate.ratePerKgRupees ?? (ratePerKgPaise / 100),
              );
              const hasPublishedRate = p.activeRate != null && p.activeRate.isSyntheticTestRate !== true && (pricingModel === 'FIXED_PER_KG'
                ? Number.isSafeInteger(ratePerKgPaise) && ratePerKgPaise > 0
                : pricingModel === 'FIXED_PER_PIECE'
                  ? Number.isSafeInteger(activeRate.ratePerPiecePaise) && Number(activeRate.ratePerPiecePaise) > 0
                  : Number.isSafeInteger(activeRate.minimumPerPiecePaise) && Number(activeRate.minimumPerPiecePaise) > 0 &&
                    Number.isSafeInteger(activeRate.maximumPerPiecePaise) && Number(activeRate.maximumPerPiecePaise) >= Number(activeRate.minimumPerPiecePaise));
              return {
                id: String(p._id || p.id),
                name: String(p.name || ''),
                code: String(p.code || ''),
                description: String(p.description || ''),
                ratePerKg,
                ratePerKgPaise,
                imageUrl: typeof p.imageUrl === 'string' ? p.imageUrl : null,
                emoji: String(p.emoji || c.emoji || '♻️'),
                hasPublishedRate,
                isSyntheticTestRate: activeRate.isSyntheticTestRate === true,
                pricingModel,
                unit: pricingModel === 'FIXED_PER_PIECE' || pricingModel === 'RANGE_PER_PIECE' ? 'PCS' as const : 'KG' as const,
                ratePerPiecePaise: activeRate.ratePerPiecePaise ?? null,
                minimumPerPiecePaise: activeRate.minimumPerPiecePaise ?? null,
                maximumPerPiecePaise: activeRate.maximumPerPiecePaise ?? null,
                indicativeMinPerKgPaise: activeRate.indicativeMinPerKgPaise ?? null,
                indicativeMaxPerKgPaise: activeRate.indicativeMaxPerKgPaise ?? null,
              };
            })
            .filter((p: ScrapProductItem) => Boolean(p.id && p.name));
          const startingRatePerKgPaise =
            c.startingRatePerKgPaise != null
              ? Number(c.startingRatePerKgPaise)
              : c.startingRatePerKgRupees != null
              ? Math.round(Number(c.startingRatePerKgRupees) * 100)
              : products.some((p) => p.unit === 'KG' && p.hasPublishedRate)
              ? Math.min(...products.filter((p) => p.unit === 'KG' && p.hasPublishedRate).map((p) => p.ratePerKgPaise))
              : null;
          const startingRatePerKg =
            startingRatePerKgPaise != null
              ? startingRatePerKgPaise / 100
              : c.startingRatePerKgRupees != null
              ? Number(c.startingRatePerKgRupees)
              : null;
          return {
            id: String(c._id || c.id),
            name: String(c.name || ''),
            code: String(c.code || ''),
            iconUrl: typeof c.iconUrl === 'string' ? c.iconUrl : null,
            emoji: String(c.emoji || '📦'),
            description: products.length
              ? products
                  .slice(0, 3)
                  .map((p: { name: string }) => p.name)
                  .join(' · ')
              : `Verified ${c.name} materials`,
            startingRatePerKg,
            startingRatePerKgPaise,
            products,
          };
        }).filter((category) => Boolean(category.id && category.name));
        const updatedAt = Date.now();
        lastCatalogNetworkRef.current = updatedAt;
        cachedCatalogRef.current = { categories: mappedCats, updatedAt };
        try {
          localStorage.setItem(CATALOG_CACHE_KEY, JSON.stringify({ categories: mappedCats, updatedAt }));
          window.dispatchEvent(new Event(CATALOG_CACHE_EVENT));
        } catch {}
        setCatalogUpdatedAt(updatedAt);
        setCatalogIsStale(false);
        const validCategoryIds = new Set(mappedCats.map((category) => category.id));
        const validProductIds = new Set(mappedCats.flatMap((category) => category.products
          .filter((product) => product.unit === 'KG' && product.hasPublishedRate).map((product) => product.id)));
        setState((previous) => ({
          ...previous,
          selectedCategoryIds: previous.selectedCategoryIds.filter((id) => validCategoryIds.has(id)),
          selectedProductIds: previous.selectedProductIds.filter((id) => validProductIds.has(id)),
        }));
      } else {
        setCatalogIsStale(true);
      cachedCatalogRef.current ??= parseCatalogCache(getCatalogCacheSnapshot());
      setCatalogError(getApiErrorMessage(catRes.error, cachedCatalogRef.current?.categories.length ? 'Showing saved rates. Refresh when online.' : 'Scrap catalog is unavailable.'));
      }

      if (weightRes.success && weightRes.data != null) {
        const payload = weightRes.data;
        // Live API may return either:
        // 1) WeightRange[] (current running server)
        // 2) { bulkLimitKg, ranges: WeightRange[] } (newer catalog payload)
        const rawRanges: WeightRangeResponse[] = Array.isArray(payload)
          ? payload
          : Array.isArray(payload?.ranges)
            ? payload.ranges
            : Array.isArray(payload?.data)
              ? payload.data
              : [];
        const limitKg =
          !Array.isArray(payload) && Number(payload?.bulkLimitKg) > 0
            ? Number(payload.bulkLimitKg)
            : 50;
        setBulkLimitKg(limitKg);

        if (rawRanges.length > 0) {
          const mappedWeights: WeightRangeItem[] = rawRanges.map((w) => {
            const minGrams = Number(
              w.minGrams != null ? w.minGrams : (Number(w.minKg) || 0) * 1000,
            );
            const maxGrams = Number(
              w.maxGrams != null ? w.maxGrams : (Number(w.maxKg) || 0) * 1000,
            );
            const minKg = minGrams / 1000;
            const maxKg = maxGrams / 1000;
            const isOpenEnded = maxKg >= 1000;
            const isBulk =
              typeof w.isBulk === 'boolean' ? w.isBulk : minKg >= limitKg;
            return {
              id: String(w._id || w.id),
              label:
                w.displayLabel ||
                w.name ||
                (isOpenEnded ? `${minKg}+ kg` : `${minKg} – ${maxKg} kg`),
              description: descriptionForRange(minGrams, maxGrams),
              bags: bagHintForRange(minGrams, maxGrams),
              minKg,
              maxKg,
              isBulk,
            };
          });
          setWeightRanges(mappedWeights);
          setState((prev) =>
            prev.selectedWeightRangeId &&
            mappedWeights.some((w) => w.id === prev.selectedWeightRangeId)
              ? prev
              : { ...prev, selectedWeightRangeId: '' },
          );
        } else {
          setWeightRanges([]);
          setCatalogError(
            'No weight ranges in the catalog yet. Ask admin to open Settings → weight ranges, or restart the API after seeding.',
          );
        }
      } else {
        setWeightRanges([]);
        if (!weightRes.success) {
          setCatalogError(getApiErrorMessage(weightRes.error, 'Unable to load weight ranges.'));
        }
      }

      if (slotRes.success && Array.isArray(slotRes.data) && slotRes.data.length > 0) {
        const mappedSlots: TimeSlotItem[] = slotRes.data.map((s) => {
          const hour = parseInt(String(s.startTime || '10').split(':')[0], 10);
          const period: TimeSlotItem['period'] =
            hour < 12 ? 'morning' : hour < 16 ? 'afternoon' : 'evening';
          return {
            id: String(s._id || s.id),
            period,
            displayLabel: s.displayLabel || `${s.startTime} - ${s.endTime}`,
            startTime: String(s.startTime || ''),
            endTime: String(s.endTime || ''),
          };
        });
        setTimeSlots(mappedSlots);
        setState((prev) =>
          prev.selectedSlotId && mappedSlots.some((slot) => slot.id === prev.selectedSlotId)
            ? prev
            : { ...prev, selectedSlotId: '' },
        );
      } else {
        setTimeSlots([]);
      }
    } catch (err: unknown) {
      setCatalogIsStale(true);
      setCatalogError(err instanceof Error ? err.message : 'Unable to load booking catalog.');
    } finally {
      setIsCatalogLoading(false);
      refreshRunningRef.current = false;
    }
  }, []);

  useEffect(() => {
    cachedCatalogRef.current = cachedCatalogSnapshot;
  }, [cachedCatalogSnapshot]);

  useEffect(() => {
    const timer = window.setTimeout(() => void refreshCatalog(true), 0);
    return () => window.clearTimeout(timer);
  }, [refreshCatalog]);

  useEffect(() => {
    const onOnline = () => void refreshCatalog(true);
    const onRevisit = () => {
      if (document.visibilityState === 'visible') {
        void refreshCatalog(true);
      }
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('focus', onRevisit);
    document.addEventListener('visibilitychange', onRevisit);
    document.addEventListener('resume', onRevisit);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('focus', onRevisit);
      document.removeEventListener('visibilitychange', onRevisit);
      document.removeEventListener('resume', onRevisit);
    };
  }, [refreshCatalog]);

  const setStep = (step: 1 | 2 | 3 | 4 | 5) => {
    setState((prev) => ({ ...prev, step }));
  };

  /**
   * S3: Direct Material-to-Booking Navigation.
   * Validates that the selected category and material are active,
   * preselects the category and material, preserves existing valid selections,
   * and navigates to the booking flow at step 1 without skipping mandatory steps.
   * Gracefully ignores unavailable or outdated material IDs.
   */
  const selectProductForBooking = useCallback((productId: string, categoryId?: string): boolean => {
    if (!productId) return false;

    let targetCat: ScrapCategoryItem | undefined;
    let targetProd: ScrapProductItem | undefined;

    if (categoryId) {
      targetCat = categories.find((c) => c.id === categoryId);
      targetProd = targetCat?.products.find((p) => p.id === productId);
    }

    if (!targetProd) {
      for (const cat of categories) {
        const prod = cat.products.find((p) => p.id === productId);
        if (prod) {
          targetCat = cat;
          targetProd = prod;
          break;
        }
      }
    }

    if (!targetCat || !targetProd || targetProd.unit !== 'KG' || !targetProd.hasPublishedRate) {
      return false;
    }

    const catId = targetCat.id;
    const prodId = targetProd.id;

    setState((prev) => {
      const validCategoryIds = new Set(categories.map((c) => c.id));
      const validProductIds = new Set(categories.flatMap((c) => c.products
        .filter((p) => p.unit === 'KG' && p.hasPublishedRate).map((p) => p.id)));

      const preservedCategories = prev.selectedCategoryIds.filter((id) => validCategoryIds.has(id));
      const preservedProducts = prev.selectedProductIds.filter((id) => validProductIds.has(id));

      const nextCategoryIds = Array.from(new Set([catId, ...preservedCategories]));
      const nextProductIds = Array.from(new Set([prodId, ...preservedProducts]));

      return {
        ...prev,
        step: 1,
        selectedCategoryIds: nextCategoryIds,
        selectedProductIds: nextProductIds,
      };
    });

    return true;
  }, [categories]);

  const toggleScrapType = (scrapTypeId: string) => {
    setState((prev) => {
      const current = prev.selectedScrapTypes ?? [];
      const exists = current.includes(scrapTypeId);
      return {
        ...prev,
        selectedScrapTypes: exists
          ? current.filter((id) => id !== scrapTypeId)
          : [...current, scrapTypeId],
      };
    });
  };

  const toggleCategory = (categoryId: string) => {
    setState((prev) => {
      const exists = prev.selectedCategoryIds.includes(categoryId);
      const updated = exists
        ? prev.selectedCategoryIds.filter((id) => id !== categoryId)
        : [...prev.selectedCategoryIds, categoryId];
      const productIds = new Set(categories.find((category) => category.id === categoryId)?.products
        .filter((product) => product.unit === 'KG' && product.hasPublishedRate).map((product) => product.id) ?? []);
      return {
        ...prev,
        selectedCategoryIds: updated,
        selectedProductIds: exists ? prev.selectedProductIds.filter((id) => !productIds.has(id)) : prev.selectedProductIds,
      };
    });
  };

  const toggleProduct = (productId: string, categoryId: string) => {
    const product = categories.find((category) => category.id === categoryId)?.products.find((item) => item.id === productId);
    if (!product || product.unit !== 'KG' || !product.hasPublishedRate) return;
    setState((previous) => {
      const selected = previous.selectedProductIds.includes(productId);
      return {
        ...previous,
        selectedCategoryIds: previous.selectedCategoryIds.includes(categoryId)
          ? previous.selectedCategoryIds
          : [...previous.selectedCategoryIds, categoryId],
        selectedProductIds: selected
          ? previous.selectedProductIds.filter((id) => id !== productId)
          : [...previous.selectedProductIds, productId],
      };
    });
  };

  const setWeightRange = (rangeId: string) => {
    setState((prev) => ({ ...prev, selectedWeightRangeId: rangeId }));
  };

  const setDate = (date: string) => {
    setState((prev) => ({ ...prev, selectedDate: date }));
  };

  const setSlot = (slotId: string) => {
    setState((prev) => ({ ...prev, selectedSlotId: slotId }));
  };

  const setAddressId = (addressId: string) => {
    setState((prev) => ({ ...prev, addressId }));
  };

  const setPaymentPreference = (pref: 'CASH' | 'UPI' | 'DONATE') => {
    setState((prev) => ({ ...prev, paymentPreference: pref }));
  };

  const setUpiId = (upiId: string) => setState((prev) => ({ ...prev, upiId }));
  const setDonationRecipientId = (donationRecipientId: string) => setState((prev) => ({ ...prev, donationRecipientId }));

  const setRemarks = (remarks: string) => {
    setState((prev) => ({ ...prev, remarks }));
  };

  const setPhotoUrls = (photoUrls: string[]) => {
    setState((prev) => ({ ...prev, photoUrls }));
  };

  const setConfirmedPickup = (pickup: ConfirmedPickupSnapshot | null) => {
    setState((prev) => ({ ...prev, confirmedPickup: pickup }));
  };

  const setPickupSize = (pickupSize: '' | 'SMALL' | 'LARGE') => {
    setState((prev) => ({ ...prev, pickupSize }));
  };

  const resetBooking = () => {
    setState({ ...initialState, selectedDate: getTomorrowDate(), paymentPreference: defaultPaymentRef.current.method, upiId: defaultPaymentRef.current.upiId });
  };

  return (
    <PickupBookingContext.Provider
      value={{
        state,
        categories,
        scrapTypes,
        isScrapTypesLoading,
        scrapTypesError,
        reconciledScrapTypeNotice,
        refreshScrapTypes,
        weightRanges,
        bulkLimitKg,
        timeSlots,
        isCatalogLoading,
        catalogError,
        catalogIsStale,
        catalogUpdatedAt: effectiveCatalogUpdatedAt,
        refreshCatalog,
        setStep,
        selectProductForBooking,
        toggleCategory,
        toggleScrapType,
        toggleProduct,
        setWeightRange,
        setDate,
        setSlot,
        setAddressId,
        setPaymentPreference,
        loadDefaultPaymentPreference,
        setUpiId,
        setDonationRecipientId,
        setRemarks,
        setPhotoUrls,
        setConfirmedPickup,
        setPickupSize,
        resetBooking,
      }}
    >
      {children}
    </PickupBookingContext.Provider>
  );
}

export function usePickupBooking() {
  const context = useContext(PickupBookingContext);
  if (!context) {
    throw new Error('usePickupBooking must be used within a PickupBookingProvider');
  }
  return context;
}
