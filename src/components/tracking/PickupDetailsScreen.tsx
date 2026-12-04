"use client";

import { Button } from '../ui';
import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  ArrowLeft,
  Calendar,
  Trash2,
  Clock,
  Sparkles,
  CheckCircle2,
  Banknote,
  Smartphone,
  HeartHandshake,
} from 'lucide-react';
import { io, type Socket } from 'socket.io-client';
import { LifecycleStepper, PickupLifecycleStatus } from './LifecycleStepper';
import { StatusNotificationBanner } from './StatusNotificationBanner';
import { EmployeeContactCard, EmployeeInfo } from './EmployeeContactCard';
import { SelectedCategoriesEditor, type ScrapTypeSnapshot } from './SelectedCategoriesEditor';
import { RescheduleModal } from './RescheduleModal';
import { AdditionalInfoSection } from './AdditionalInfoSection';
import { CustomerScrapPhotosSection } from '../booking/CustomerScrapPhotosSection';
import { CancelPickupModal } from './CancelPickupModal';
import { PickupQrCard } from './PickupQrCard';
import { ClosingCodeCard } from './ClosingCodeCard';
import { PaymentMethodSheet, type PaymentPreference } from './PaymentMethodSheet';
import { CustomerPickupBeneficiaryPanel } from './CustomerPickupBeneficiaryPanel';
import { CustomerTransactionAuthorizationStatus } from './CustomerTransactionAuthorizationStatus';
import { apiClient, getSocketBaseUrl } from '../../lib/api-client';

interface PickupCategoryReference {
  _id?: string;
  code?: string;
  name?: string;
  imageUrl?: string;
}

type PickupCategory = string | PickupCategoryReference;

interface PickupLineItem {
  productId?: string;
  productName?: string;
  amount?: number;
  amountPaise?: number;
  netWeightGrams?: number;
  appliedUnitRatePaise?: number;
  pieceCount?: number;
  quantity?: number;
  unit?: string;
}

interface PickupSummary {
  summaryHash?: string;
  items?: PickupLineItem[];
  totals?: { totalAmountPaise?: number; netWeightGrams?: number };
}

interface PickupInvoice {
  invoiceNumber?: string;
  issuedAt?: string;
  totalAmount?: number;
  lineItems?: PickupLineItem[];
  settlementDetails?: { type?: string };
}

export interface PickupDetailData {
  _id?: string;
  id?: string;
  pickupCode: string;
  status: PickupLifecycleStatus | string;
  scheduledDate: string;
  selectedScrapTypes?: string[];
  selectedScrapTypeNames?: string[];
  selectedScrapTypeSnapshots?: ScrapTypeSnapshot[];
  customerUpiId?: string; // YYYY-MM-DD
  donationRecipientId?: string | null;
  timeSlotSnapshot?: {
    startTime: string;
    endTime: string;
    displayLabel: string;
  };
  timeSlotId?: string;
  categories: PickupCategory[];
  confirmation?: { summaryHash?: string };
  totals?: { totalAmount?: number };
  timestamps?: { completedAt?: string };
  estimatedWeightSnapshot?: {
    name: string;
    displayLabel: string;
  };
  settlementPreference?: string;
  assignment?: EmployeeInfo | null;
  preparation?: {
    tools?: string[];
    remarks?: string;
  };
  photos?: Array<{ fileUrl: string }> | string[];
}

interface PickupDetailsScreenProps {
  sharedSocket?: Socket | null;
  pickupId?: string;
  initialPickup?: PickupDetailData | null;
  onBack: () => void;
  onPickupCancelled?: () => void;
}

interface PickupPaymentStatus {
  payoutStatus: 'NOT_RECORDED' | 'PENDING_CONFIRMATION' | 'CONFIRMED' | 'FAILED' | 'NOT_APPLICABLE' | string;
  truthfulPaymentStatus?: 'PENDING' | 'SUCCESSFUL' | 'UNSUCCESSFUL' | 'UNDER_INVESTIGATION' | 'PARTIALLY_REVERSED' | 'REVERSED' | string;
  canContinueJourney?: boolean;
  maskedDestination?: string | null;
  confirmedReversalPaise?: number;
  effectivePaidPaise?: number;
  outstandingObligationPaise?: number;
  payoutConfirmedAt?: string | null;
  amountPaise: number | null;
  method: string | null;
  reference: string | null;
  payoutFailureReason?: string | null;
  history?: Array<{ eventType: string; occurredAt?: string; payoutStatus?: string; amountPaise?: number }>;
}

const isCategoryReference = (value: unknown): value is PickupCategoryReference =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const normalizeCategories = (raw: unknown): PickupCategory[] => {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw.filter((value): value is PickupCategory => typeof value === 'string' || isCategoryReference(value));
  if (typeof raw === 'string') {
    return raw.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
  }
  return [];
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

export const PickupDetailsScreen: React.FC<PickupDetailsScreenProps> = ({
  sharedSocket,
  pickupId,
  initialPickup,
  onBack,
  onPickupCancelled,
}) => {
  const [pickup, setPickup] = useState<PickupDetailData | null>(() => {
    if (initialPickup) {
      return {
        ...initialPickup,
        categories: normalizeCategories(initialPickup.categories),
      };
    }
    return null;
  });

  const [isLoading, setIsLoading] = useState(!initialPickup);
  const [isRescheduleOpen, setIsRescheduleOpen] = useState(false);
  const [isCancelModalOpen, setIsCancelModalOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [summary, setSummary] = useState<PickupSummary | null>(null);
  // The invoice of a completed pickup: what was weighed, what was paid and how.
  const [invoice, setInvoice] = useState<PickupInvoice | null>(null);
  const [paymentStatus, setPaymentStatus] = useState<PickupPaymentStatus | null>(null);
  const fetchSequence = useRef(0);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((msg: string) => {
    if (toastTimerRef.current !== null) clearTimeout(toastTimerRef.current);
    setToastMessage(msg);
    toastTimerRef.current = setTimeout(() => {
      toastTimerRef.current = null;
      setToastMessage(null);
    }, 3000);
  }, []);

  useEffect(() => () => {
    if (toastTimerRef.current !== null) clearTimeout(toastTimerRef.current);
  }, []);

  const currentPickupId = pickup?._id || pickup?.id || pickupId || '';

  // Fetch fresh pickup details from backend API
  const fetchPickupDetails = useCallback(async () => {
    if (!currentPickupId) return;
    const sequence = ++fetchSequence.current;
    try {
      const res = await apiClient.get<PickupDetailData>(`/customer/pickups/${currentPickupId}`);
      if (sequence === fetchSequence.current && res.success && res.data) {
        setPickup({
          ...res.data,
          categories: normalizeCategories(res.data.categories),
        });
      }
    } catch {
      // Keep existing state
    } finally {
      if (sequence === fetchSequence.current) setIsLoading(false);
    }
  }, [currentPickupId]);

  useEffect(() => {
    if (!currentPickupId) return;
    let active = true;
    queueMicrotask(() => {
      if (active) void fetchPickupDetails();
    });
    return () => {
      active = false;
      fetchSequence.current += 1;
    };
  }, [currentPickupId, fetchPickupDetails]);

  // Reuse the app-level customer socket when mounted in the main application.
  useEffect(() => {
    if (!currentPickupId || sharedSocket === null) return;
    const ownsSocket = sharedSocket === undefined;
    let socket: Socket | null = sharedSocket ?? null;
    let disposed = false;
    let detach = () => {};
    let paymentStatusRequestVersion = 0;

    const initializeSocket = async () => {
      if (!socket) {
        const token = await apiClient.getValidAccessToken();
        if (!token || disposed) return;
        socket = io(getSocketBaseUrl(), {
          auth: { token: `Bearer ${token}` },
          transports: ['websocket', 'polling'],
          autoConnect: true,
        });
      }
      const activeSocket = socket;

    const joinPickupRoom = () => activeSocket.emit('join_pickup_room', { pickupId: currentPickupId });
    const onStatusChanged = (payload: unknown) => {
      const event = isRecord(payload) ? payload : {};
      const next = event.toStatus || event.status;
      if (!next) return;
      void fetchPickupDetails();
      showToast(
        event.action === 'RESCHEDULED'
          ? 'Your pickup has been rescheduled'
          : `Pickup status updated: ${String(next).replace(/_/g, ' ').toLowerCase()}`,
      );
    };
    const onCompleted = () => {
      if (disposed) return;
      void fetchPickupDetails();
      const requestVersion = ++paymentStatusRequestVersion;
      void (async () => {
        try {
          const result = await apiClient.get<PickupPaymentStatus>(`/customer/pickups/${currentPickupId}/payment-status`);
          if (disposed || requestVersion !== paymentStatusRequestVersion) return;
          if (result.success && result.data) {
            setPaymentStatus(result.data);
            showToast(result.data.payoutStatus === 'CONFIRMED' ? 'Pickup completed and payout confirmed.' : result.data.payoutStatus === 'PENDING_CONFIRMATION' ? 'Pickup completed. Electronic payout is awaiting confirmation.' : 'Pickup completed.');
          } else {
            showToast('Pickup completed.');
          }
        } catch {
          if (!disposed && requestVersion === paymentStatusRequestVersion) {
            showToast('Pickup completed. Payment status could not be refreshed.');
          }
        }
      })();
    };
    const onAssigned = () => {
      void fetchPickupDetails();
      showToast('An employee has been assigned to your pickup!');
    };

    const onSessionExpired = () => {
      if (document.visibilityState === 'visible' && navigator.onLine) void apiClient.refreshSession();
    };
    const onTokenUpdated = async () => {
      if (!ownsSocket) return;
      const token = await apiClient.getAccessToken();
      if (!token || disposed) return;
      activeSocket.auth = { token: `Bearer ${token}` };
      activeSocket.disconnect();
      if (navigator.onLine && document.visibilityState === 'visible') activeSocket.connect();
    };

    activeSocket.on('connect', joinPickupRoom);
    activeSocket.on('pickup.status_changed', onStatusChanged);
    activeSocket.on('pickup.completed', onCompleted);
    activeSocket.on('pickup.assigned', onAssigned);
    activeSocket.on('session.expired', onSessionExpired);
    if (ownsSocket) window.addEventListener('aslikaata:access-token-updated', onTokenUpdated);
    if (activeSocket.connected) joinPickupRoom();

    detach = () => {
      activeSocket.off('connect', joinPickupRoom);
      activeSocket.off('pickup.status_changed', onStatusChanged);
      activeSocket.off('pickup.completed', onCompleted);
      activeSocket.off('pickup.assigned', onAssigned);
      activeSocket.off('session.expired', onSessionExpired);
      if (ownsSocket) window.removeEventListener('aslikaata:access-token-updated', onTokenUpdated);
      if (activeSocket.connected) activeSocket.emit('leave_pickup_room', { pickupId: currentPickupId });
      if (ownsSocket) activeSocket.disconnect();
    };
    };

    void initializeSocket();
    return () => {
      disposed = true;
      detach();
    };
  }, [currentPickupId, fetchPickupDetails, sharedSocket, showToast]);
  // Normalize category IDs list safely
  const categoryIds = React.useMemo(() => {
    const cats = normalizeCategories(pickup?.categories);
    return cats
      .map((c) => (typeof c === 'string' ? c : c._id || c.code || c.name || ''))
      .filter(Boolean);
  }, [pickup?.categories]);

  // Handle rescheduling
  const handleReschedule = async (newDate: string, newSlotId?: string, reason?: string) => {
    const res = await apiClient.patch(`/customer/pickups/${currentPickupId}/reschedule`, {
      scheduledDate: newDate,
      timeSlotId: newSlotId,
      reason,
    });
    if (res.success) {
      showToast('Pickup rescheduled successfully');
      await fetchPickupDetails();
    } else {
      showToast('Could not reschedule pickup');
    }
  };

  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);

  const handleSavePaymentMethod = async (preference: PaymentPreference, upiId?: string, donationRecipientId?: string) => {
    const res = await apiClient.patch<{ settlementPreference?: string; customerUpiId?: string | null }>(
      `/customer/pickups/${currentPickupId}/payment-method`,
      { settlementPreference: preference, upiId, donationRecipientId },
    );
    if (!res.success) {
      throw new Error(typeof res.error === 'string' ? res.error : 'Could not update payment method');
    }
    setPickup((prev) =>
      prev
        ? {
            ...prev,
            settlementPreference: preference,
            customerUpiId: upiId || undefined,
            donationRecipientId: donationRecipientId || null,
          }
        : null,
    );
    showToast('Payment method updated');
  };

  // Handle cancellation
  const handleCancelPickup = async (reason: string) => {
    const res = await apiClient.post(`/customer/pickups/${currentPickupId}/cancel`, { reason });
    if (!res.success) {
      throw new Error(typeof res.error === 'string' ? res.error : 'Could not cancel pickup');
    }
    setPickup((prev) => (prev ? { ...prev, status: 'CANCELLED' } : null));
    showToast('Pickup request cancelled');
    setTimeout(() => {
      if (onPickupCancelled) onPickupCancelled();
      else onBack();
    }, 1500);
  };

  // Format date helper
  const formattedDate = (() => {
    if (!pickup?.scheduledDate) return '';
    try {
      const d = new Date(pickup.scheduledDate);
      if (isNaN(d.getTime())) return pickup.scheduledDate;
      return d.toLocaleDateString('en-IN', {
        weekday: 'short',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
    } catch {
      return pickup?.scheduledDate || '';
    }
  })();

  const isAssigned = Boolean(
    pickup?.assignment || (pickup && (
      pickup.status === 'ASSIGNED' ||
      pickup.status === 'ON_THE_WAY' ||
      pickup.status === 'ARRIVED' ||
      pickup.status === 'VERIFIED' ||
      pickup.status === 'IN_PROGRESS' ||
      pickup.status === 'MEASURED' ||
      pickup.status === 'SUMMARY_READY' ||
      pickup.status === 'CUSTOMER_CONFIRMED' ||
      pickup.status === 'PAYMENT_PENDING' ||
      pickup.status === 'SETTLED' ||
      pickup.status === 'INVOICED' ||
      pickup.status === 'COMPLETED'
    ))
  );

  const isLocked = Boolean(pickup && [
    'VERIFIED', 'IN_PROGRESS', 'MEASURED', 'SUMMARY_READY', 'CUSTOMER_CONFIRMED',
    'PAYMENT_PENDING', 'SETTLED', 'OTP_VERIFIED', 'INVOICED', 'COMPLETED', 'CANCELLED', 'FAILED',
  ].includes(pickup.status));

  // The weighing summary, from the moment it is ready until the pickup is completed. If the picker
  // re-weighs, the summary hash changes and this loads the new amounts (and the card below, a new code).
  const liveSummaryHash = pickup?.confirmation?.summaryHash;
  const pickupStatus = pickup?.status;
  useEffect(() => {
    let active = true;
    if (!pickupStatus || !currentPickupId) return () => { active = false; };
    if (['SUMMARY_READY', 'CUSTOMER_CONFIRMED', 'PAYMENT_PENDING', 'SETTLED'].includes(String(pickupStatus))) {
      apiClient.getSummary<PickupSummary>(currentPickupId).then((res) => {
        if (active && res.success && res.data) {
          setSummary(res.data);
          if (pickupStatus === 'SUMMARY_READY' && res.data.summaryHash) {
            void apiClient.post(`/customer/pickups/${currentPickupId}/review-start`);
          }
        }
      });
    }
    return () => { active = false; };
  }, [pickupStatus, currentPickupId, liveSummaryHash]);

  const isCompleted = pickup?.status === 'COMPLETED';
  useEffect(() => {
    if (!isCompleted || !currentPickupId) return;
    apiClient.get<PickupInvoice>(`/pickups/${currentPickupId}/invoice`).then((res) => {
      if (res.success && res.data) setInvoice(res.data);
    });
    apiClient.get<PickupPaymentStatus>(`/customer/pickups/${currentPickupId}/payment-status`).then((res) => {
      if (res.success && res.data) setPaymentStatus(res.data);
    });
  }, [isCompleted, currentPickupId]);

  const formatRupees = (paise?: number) =>
    `₹${((Number(paise) || 0) / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const paidType = String(paymentStatus?.method || invoice?.settlementDetails?.type || pickup?.settlementPreference || 'UNKNOWN');
  const paidMethodLabel = paidType === 'UPI' ? 'UPI' : paidType === 'BANK_TRANSFER' ? 'Bank transfer' : paidType === 'DONATE' ? 'Donated to NGO' : paidType === 'CASH' ? 'Cash' : 'Method unavailable';
  const payoutConfirmed = paymentStatus?.canContinueJourney === true
    && paymentStatus.payoutStatus === 'CONFIRMED'
    && (!paymentStatus.truthfulPaymentStatus || paymentStatus.truthfulPaymentStatus === 'SUCCESSFUL');
  const payoutPending = paymentStatus?.payoutStatus === 'PENDING_CONFIRMATION';
  const payoutLabel = paidType === 'DONATE' ? 'Donation recorded' : payoutConfirmed ? (paidType === 'UPI' ? 'Payout confirmed via UPI' : paidType === 'BANK_TRANSFER' ? 'Payout confirmed via bank transfer' : 'Cash payment recorded at doorstep') : payoutPending ? 'Electronic payout awaiting confirmation' : 'Payment status unconfirmed';
  const paidAmountPaise = invoice?.totalAmount ?? pickup?.totals?.totalAmount;
  const completedAtLabel = (() => {
    const at = pickup?.timestamps?.completedAt || invoice?.issuedAt;
    if (!at) return '';
    try {
      return new Date(at).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    } catch {
      return '';
    }
  })();

  return (
    <div className="customer-screen w-full no-scrollbar bg-canvas pb-safe flex flex-col">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="customer-toast fixed top-4 inset-x-4 z-50 flex justify-center pointer-events-none animate-in fade-in slide-in-from-top-4">
          <div className="bg-slate-900/90 text-white text-xs font-bold px-4 py-2.5 rounded-full shadow-lg  flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-emerald-400" />
            <span>{toastMessage}</span>
          </div>
        </div>
      )}

      {/* Dedicated Centred Header — no manual refresh */}
      <header className="shrink-0 relative z-30 bg-[#FEFEFE] border-b border-[#DCE7DF] px-4 py-3 flex items-center justify-between">
        <Button
          onClick={onBack}
          className="w-9 h-9 rounded-full bg-[#FEFEFE] border border-[#DCE7DF] flex items-center justify-center text-[#202B24] hover:bg-[#EAF4EC] transition-all cursor-pointer"
          aria-label="Back"
        >
          <ArrowLeft className="w-4 h-4 stroke-[2.5]" />
        </Button>

        <div className="text-center">
          <h1 className="text-[16px] font-bold text-[#202B24] tracking-tight">
            Pickup details
          </h1>
          <p className="data-value text-[11px] text-[#74847A] font-semibold uppercase tracking-wider">
            #{pickup?.pickupCode || '...'}
          </p>
        </div>

        <div className="w-9 h-9" aria-hidden="true" />
      </header>

      {/* Main Container */}
      {isLoading && !pickup ? (
        <div className="flex-1 flex flex-col items-center justify-center p-12 text-center my-auto">
          <div className="w-8 h-8 rounded-full border-2 border-[#DCE7DF] border-t-[#1B5E3A] animate-spin mb-3" />
          <p className="text-xs font-medium text-[#5B7062]">Loading pickup details...</p>
        </div>
      ) : !pickup ? (
        <div className="flex-1 flex flex-col items-center justify-center p-8 text-center my-auto">
          <p className="text-sm font-medium text-slate-700">Pickup Record Not Found</p>
          <p className="text-xs text-slate-400 mt-1 max-w-xs">
            This pickup could not be located on the server. Please verify your order list.
          </p>
          <Button
            onClick={onBack}
            className="mt-4 px-4 py-2 bg-brand text-white rounded-xl text-xs font-bold cursor-pointer hover:bg-[var(--brand-dark)]"
          >
            Return to My Pickups
          </Button>
        </div>
      ) : (
        <>
          <main className="customer-main px-4 py-3 pb-6 max-w-md mx-auto w-full">
            {isCompleted && (
              <section className="mb-4 rounded-2xl border border-[#CFE1D3] bg-[#EAF4EC] p-4 text-center">
                <div className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-[#1B5E3A] text-white"><CheckCircle2 className="h-6 w-6" /></div>
                <h2 className="mt-2.5 text-lg font-bold text-[#1B5E3A]">Pickup completed</h2>
                <p className="mt-1 text-xs text-[#5B7062]">Your scrap collection and payment record are ready.</p>
                {paidAmountPaise != null && <p className="data-value mt-2 text-xl font-extrabold text-[#1B5E3A]">{formatRupees(paidAmountPaise)}</p>}
                {(completedAtLabel || invoice?.invoiceNumber) && <p className="mt-1.5 text-[11px] text-[#5B7062]">{[completedAtLabel, invoice?.invoiceNumber ? `Invoice ${invoice.invoiceNumber}` : ''].filter(Boolean).join(' · ')}</p>}
              </section>
            )}

            {!isAssigned && !isCompleted && <><LifecycleStepper status={pickup.status} /><StatusNotificationBanner status={pickup.status} /></>}

            {['SUMMARY_READY', 'CUSTOMER_CONFIRMED', 'PAYMENT_PENDING', 'SETTLED'].includes(String(pickup.status)) && summary && (
              <section className="mb-4 space-y-3 rounded-2xl border border-emerald-200 bg-[#FEFEFE] p-4">
                <div className="flex items-center gap-2 text-sm font-bold text-[#202B24]">
                  <CheckCircle2 className="h-4 w-4 text-emerald-700" /> Collection confirmation · #{pickup.pickupCode}
                </div>
                <p className="text-xs leading-5 text-[#5B7062]">Review each item, weight, rate and total. Confirm your payment or donation choice below.</p>
                {(summary.items || []).map((item, index) => (
                  <div key={`${item.productId || 'item'}-${index}`} className="flex items-start justify-between gap-3 border-b border-slate-100 pb-2 text-xs">
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900">{item.productName || 'Item'}</p>
                      <p className="mt-0.5 text-slate-600">{['PIECE', 'PCS'].includes(String(item.unit).toUpperCase())
                        ? `${item.pieceCount ?? item.quantity ?? 0} pieces` : `${((item.netWeightGrams || 0) / 1000).toFixed(2)} kg`}
                        {typeof item.appliedUnitRatePaise === 'number' ? ` · ₹${(item.appliedUnitRatePaise / 100).toFixed(2)}/${['PIECE', 'PCS'].includes(String(item.unit).toUpperCase()) ? 'piece' : 'kg'}` : ''}</p>
                    </div>
                    <strong className="shrink-0 text-emerald-800">₹{((item.amountPaise || 0) / 100).toFixed(2)}</strong>
                  </div>
                ))}
                <div className="flex justify-between text-xs text-slate-600"><span>Total weight</span><span>{summary.totals?.netWeightGrams ? `${(summary.totals.netWeightGrams / 1000).toFixed(2)} kg` : 'No weight-based items'}</span></div>
                <div className="flex justify-between border-t pt-2 text-sm font-bold">
                  <span>Final collection value</span><span className="data-value">₹{((summary.totals?.totalAmountPaise || 0) / 100).toFixed(2)}</span>
                </div>
                {currentPickupId && (pickup.settlementPreference === 'UPI' || pickup.settlementPreference === 'BANK_TRANSFER') && summary.summaryHash && ['SUMMARY_READY', 'CUSTOMER_CONFIRMED'].includes(String(pickup.status)) && (
                  <CustomerPickupBeneficiaryPanel pickupId={currentPickupId} summaryHash={summary.summaryHash} amountPaise={summary.totals?.totalAmountPaise ?? 0} />
                )}
                {currentPickupId && <ClosingCodeCard
                  key={`${currentPickupId}:${summary.summaryHash || ''}:${pickup.settlementPreference || 'CASH'}`}
                  pickupId={currentPickupId}
                  pickupCode={pickup.pickupCode}
                  status={String(pickup.status)}
                  paymentMethod={pickup.settlementPreference || 'CASH'}
                />}
              </section>
            )}

            <div className="mb-4"><SelectedCategoriesEditor selectedScrapTypeSnapshots={pickup.selectedScrapTypeSnapshots} selectedScrapTypeNames={pickup.selectedScrapTypeNames} selectedCategoryIds={pickup.selectedScrapTypes?.length ? pickup.selectedScrapTypes : categoryIds} rawCategories={pickup.categories} /></div>

            {isAssigned && pickup.assignment && <div className="mb-4"><EmployeeContactCard employee={pickup.assignment} hideCall={isCompleted} /></div>}

            {isAssigned && !isCompleted && ['ASSIGNED', 'ON_THE_WAY', 'ARRIVED'].includes(String(pickup.status)) && currentPickupId && (
              <div className="mb-4"><PickupQrCard key={`${currentPickupId}:${pickup.assignment?.employeeCode || ''}`} pickupId={currentPickupId} pickupCode={pickup.pickupCode} status={String(pickup.status)} emphasized={pickup.status === 'ON_THE_WAY' || pickup.status === 'ARRIVED'} /></div>
            )}

        {/* 4. Scheduled Slot */}
        <div className="w-full bg-[#FEFEFE] rounded-2xl p-4 border border-[#DCE7DF] mb-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#EAF4EC] text-[#1B5E3A] flex items-center justify-center">
              <Calendar className="w-5 h-5 stroke-[2.2]" />
            </div>
            <div>
              <p className="text-[11px] font-semibold text-[#74847A] uppercase tracking-wider">
                Scheduled slot
              </p>
              <h4 className="text-[15px] font-bold text-[#202B24] mt-0.5">
                {formattedDate}
              </h4>
              <p className="text-[12px] font-medium text-[#5B7062] flex items-center gap-1 mt-0.5">
                <Clock className="w-3.5 h-3.5 text-[#74847A]" />
                {pickup.timeSlotSnapshot?.displayLabel || '—'}
              </p>
            </div>
          </div>

          {!isLocked && (
            <Button
              onClick={() => setIsRescheduleOpen(true)}
              className="text-xs font-bold text-[#1B5E3A] bg-[#EAF4EC] hover:bg-[#DCE7DF] border border-[#DCE7DF] px-3 py-1.5 rounded-xl transition-colors cursor-pointer"
            >
              Reschedule
            </Button>
          )}
        </div>

        {/* 5. Payment Method */}
        <div className="w-full bg-[#FEFEFE] rounded-2xl p-4 border border-[#DCE7DF] mb-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#EAF4EC] text-[#1B5E3A] flex items-center justify-center shrink-0">
              {pickup.settlementPreference === 'UPI' ? (
                <Smartphone className="w-5 h-5 stroke-[2.2]" />
              ) : pickup.settlementPreference === 'DONATE' ? (
                <HeartHandshake className="w-5 h-5 stroke-[2.2]" />
              ) : (
                <Banknote className="w-5 h-5 stroke-[2.2]" />
              )}
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-[#74847A] uppercase tracking-wider">
                {isCompleted ? 'Payment' : 'Payment method'}
              </p>
              <h4 className="text-[15px] font-bold text-[#202B24] mt-0.5">
                {isCompleted
                  ? paidMethodLabel
                  : pickup.settlementPreference === 'UPI'
                  ? 'UPI'
                  : pickup.settlementPreference === 'DONATE'
                  ? 'Donation'
                  : 'Cash'}
              </h4>
              <p className="data-value text-[12px] text-[#5B7062] mt-0.5 truncate">
                {isCompleted
                  ? payoutConfirmed
                    ? `${formatRupees(paidAmountPaise)} paid`
                    : payoutPending
                      ? 'Payout is awaiting confirmation'
                      : paymentStatus?.payoutStatus === 'FAILED'
                        ? 'Payout failed; contact support'
                        : paymentStatus?.payoutStatus === 'REVERSED'
                          ? 'Payout reversed; contact support'
                        : paidType === 'DONATE'
                          ? 'Donation recorded'
                          : 'Payout status unavailable'
                  : pickup.settlementPreference === 'UPI' && pickup.customerUpiId
                    ? pickup.customerUpiId
                    : pickup.settlementPreference === 'DONATE'
                      ? 'Donated to community drives'
                      : 'Cash paid at doorstep'}
              </p>
            </div>
          </div>

          {isCompleted ? (
            <span className={`text-[11px] font-bold px-3 py-1 rounded-full inline-flex items-center gap-1 shrink-0 ${payoutConfirmed ? 'text-white bg-[#1B5E3A]' : payoutPending ? 'text-amber-900 bg-amber-100' : paymentStatus?.payoutStatus === 'FAILED' ? 'text-rose-800 bg-rose-100' : 'text-slate-700 bg-slate-100'}`}>
              {payoutConfirmed ? <><CheckCircle2 className="w-3 h-3" /> Confirmed</> : payoutPending ? 'Pending' : paymentStatus?.payoutStatus === 'FAILED' ? 'Failed' : paymentStatus?.payoutStatus === 'REVERSED' ? 'Reversed' : paidType === 'DONATE' ? 'Recorded' : 'Unavailable'}
            </span>
          ) : !isLocked ? (
            <Button
              onClick={() => setIsPaymentModalOpen(true)}
              className="text-xs font-bold text-[#1B5E3A] bg-[#EAF4EC] hover:bg-[#DCE7DF] border border-[#DCE7DF] px-3 py-1.5 rounded-xl transition-colors cursor-pointer shrink-0"
            >
              Change
            </Button>
          ) : (
            <span className="text-[11px] font-semibold text-[#1B5E3A] bg-[#EAF4EC] px-2.5 py-1 rounded-full shrink-0">
              Locked
            </span>
          )}
        </div>

        {/* 6. Scrap Images */}
        {currentPickupId && (
          <div className="mb-4">
            <CustomerScrapPhotosSection key={currentPickupId} pickupId={currentPickupId} pickupStatus={String(pickup.status)} variant="pickup-details" />
          </div>
        )}

        {/* 7. Additional Information (Read-Only) */}
        <AdditionalInfoSection
          initialTools={pickup.preparation?.tools || []}
          initialRemarks={pickup.preparation?.remarks}
        />

        {/* Final receipt of a completed pickup: what was weighed and paid */}
        {isCompleted && invoice && (
          <div className="w-full bg-white rounded-2xl p-4 border border-emerald-200 mb-4 space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
              <CheckCircle2 className="w-4 h-4 text-emerald-700" /> Weighing summary
            </div>
            {(invoice.lineItems || []).map((item, index) => (
              <div key={item.productId || index} className="flex justify-between text-xs">
                <span>{item.productName || 'Item'} · {(item.netWeightGrams || 0) / 1000} kg</span>
                <strong className="data-value">{formatRupees(item.amount)}</strong>
              </div>
            ))}
            <div className="flex justify-between border-t pt-2 text-sm font-bold">
              <span>{payoutConfirmed ? 'Payout received' : 'Amount payable'}</span>
              <span className="data-value text-emerald-700">{formatRupees(invoice.totalAmount)}</span>
            </div>
            {paymentStatus?.maskedDestination && (
              <div className="flex justify-between text-xs text-slate-600">
                <span>Destination</span>
                <span>{paymentStatus.maskedDestination}</span>
              </div>
            )}
            {typeof paymentStatus?.confirmedReversalPaise === 'number' && paymentStatus.confirmedReversalPaise > 0 && (
              <div className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-900 space-y-0.5">
                <p>Effective Paid: <strong>₹{((paymentStatus.effectivePaidPaise ?? 0) / 100).toFixed(2)}</strong></p>
                <p>Reversed: <strong>₹{(paymentStatus.confirmedReversalPaise / 100).toFixed(2)}</strong> · Outstanding: <strong>₹{((paymentStatus.outstandingObligationPaise ?? 0) / 100).toFixed(2)}</strong></p>
              </div>
            )}
            <div className={`rounded-lg px-3 py-2 text-xs font-semibold ${payoutConfirmed ? 'bg-emerald-50 text-emerald-800' : payoutPending ? 'bg-amber-50 text-amber-800' : 'bg-slate-50 text-slate-700'}`}>
              {payoutLabel}{paymentStatus?.reference ? ` · Reference ${paymentStatus.reference}` : ''}{paymentStatus?.payoutConfirmedAt ? ` · ${new Date(paymentStatus.payoutConfirmedAt).toLocaleString('en-IN')}` : ''}
            </div>
            {paymentStatus?.history?.length ? <ol aria-label="Payout status history" className="space-y-1 text-[11px] text-slate-500">{paymentStatus.history.map((event, index) => <li key={`${event.eventType}-${event.occurredAt || index}`}>{event.occurredAt ? new Date(event.occurredAt).toLocaleString('en-IN') : 'Recorded'} · {event.payoutStatus || event.eventType.replace('STATUS_', '').replaceAll('_', ' ').toLowerCase()}</li>)}</ol> : null}
          </div>
        )}

        {currentPickupId && <CustomerTransactionAuthorizationStatus pickupId={currentPickupId} />}

        {/* 8. Cancel Pickup Request Action (Image 4) */}
        {!isLocked && (
          <div className="pt-2">
            <Button aria-label="Delete"
              onClick={() => setIsCancelModalOpen(true)}
              className="w-full py-3 px-4 rounded-2xl border-2 border-rose-200 bg-white hover:bg-rose-50/60 active:scale-[0.99] text-rose-600 font-bold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer shadow-2xs group"
            >
              <Trash2 className="w-4 h-4 stroke-[2.2] group-hover:rotate-6 transition-transform" />
              <span>Cancel Pickup Request</span>
            </Button>
          </div>
        )}
        </main>

        {/* Reschedule Modal */}
        {isRescheduleOpen && (
          <RescheduleModal
            isOpen
            currentScheduledDate={pickup.scheduledDate}
            currentTimeSlot={pickup.timeSlotId || pickup.timeSlotSnapshot?.displayLabel || ''}
            onClose={() => setIsRescheduleOpen(false)}
            onReschedule={handleReschedule}
          />
        )}

        {/* Payment Method Sheet */}
        <PaymentMethodSheet
          isOpen={isPaymentModalOpen}
          onClose={() => setIsPaymentModalOpen(false)}
          currentPreference={pickup.settlementPreference}
          currentUpiId={pickup.customerUpiId}
          currentDonationRecipientId={pickup.donationRecipientId}
          onSave={handleSavePaymentMethod}
        />

        {/* Cancel Confirmation Modal */}
        <CancelPickupModal
          isOpen={isCancelModalOpen}
          pickupCode={pickup.pickupCode}
          onClose={() => setIsCancelModalOpen(false)}
          onConfirmCancel={handleCancelPickup}
        />
      </>
    )}
  </div>
);
};
