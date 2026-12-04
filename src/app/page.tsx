"use client";

import React, { useState, useEffect, useCallback } from 'react';
import { io, type Socket } from 'socket.io-client';
import { Capacitor } from '@capacitor/core';
import Image from 'next/image';
import { AuthProvider, useAuth } from '../context/AuthContext';
import { LocationProvider, useLocation, LocationData } from '../context/LocationContext';
import { TopAppBar } from '../components/layout/TopAppBar';
import { BottomNavbar, NavTab } from '../components/layout/BottomNavbar';
import { OnboardingCarousel } from '../components/onboarding/OnboardingCarousel';
import { LocationPermissionScreen } from '../components/location/LocationPermissionScreen';
import { LocationBottomSheetModal } from '../components/location/LocationBottomSheetModal';
import { LoginScreen } from '../components/auth/LoginScreen';
import { OtpVerificationScreen } from '../components/auth/OtpVerificationScreen';
import { PersonalizationScreen } from '../components/auth/PersonalizationScreen';
import { NearbyPickupBanner } from '../components/home/NearbyPickupBanner';
import { HeroPromoCarousel } from '../components/home/HeroPromoCarousel';
import { TodayScrapRatesPreview } from '../components/home/TodayScrapRatesPreview';
import { OurApproachSection } from '../components/home/OurApproachSection';
import footerStyles from '../components/home/HomepageFooter.module.css';
import { BulkDisposalCard } from '../components/home/BulkDisposalCard';
import { ScrapRatesScreen } from '../components/catalog/ScrapRatesScreen';
import { PickupBookingProvider, usePickupBooking, type ConfirmedPickupSnapshot } from '../context/PickupBookingContext';
import { BookingWizardModal } from '../components/booking/BookingWizardModal';
import { PickupDetailsScreen, type PickupDetailData } from '../components/tracking/PickupDetailsScreen';
import { MyPickupsScreen } from '../components/pickups/MyPickupsScreen';
import type { PickupItemData } from '../components/pickups/PickupCard';
import { ProfileScreen } from '../components/profile/ProfileScreen';
import { ServerDownScreen } from '../components/common/ServerDownScreen';
import { apiClient, getSocketBaseUrl } from '../lib/api-client';
import { SHOW_BULK_UI } from '../lib/booking-helpers';
import { onPushOpen, PUSH_RECEIVED_EVENT } from '../lib/push';
import { Scale, LogOut, Package, ArrowRight, RefreshCw, Calendar, Clock, Sparkles } from 'lucide-react';

type AppFlowStep = 'loading' | 'onboarding' | 'location' | 'login' | 'otp' | 'personalize' | 'app';
type CustomerPickupRecord = Omit<PickupItemData, 'assignment'> & {
  assignment?: { employeeName?: string; employeeCode?: string; employeeVerified?: boolean; employeePhotoUrl?: string | null };
};
type NativeBackEvent = { canGoBack?: boolean };
type NativeAppPlugin = {
  addListener?: (eventName: 'backButton', callback: (event: NativeBackEvent) => void) => Promise<{ remove: () => void }>;
  exitApp?: () => Promise<void>;
};
type NativeBackWindow = Window & { Capacitor?: { Plugins?: { App?: NativeAppPlugin } } };

function CustomerApp() {
  const [currentStep, setCurrentStep] = useState<AppFlowStep>('loading');
  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [catalogTarget, setCatalogTarget] = useState<{ categoryId: string; productId: string } | null>(null);
  const [pendingPhone, setPendingPhone] = useState<string>('');
  const [pendingDevOtp, setPendingDevOtp] = useState<string | null>(null);
  const [returningFromOtp, setReturningFromOtp] = useState(false);
  const [selectedPickupForDetails, setSelectedPickupForDetails] = useState<CustomerPickupRecord | PickupDetailData | ConfirmedPickupSnapshot | true | null>(null);
  const [myPickups, setMyPickups] = useState<CustomerPickupRecord[]>([]);
  const [isLoadingPickups, setIsLoadingPickups] = useState(true);
  const [pickupSocket, setPickupSocket] = useState<Socket | null>(null);
  const [isServerDown, setIsServerDown] = useState(false);
  const [serverErrorDetails, setServerErrorDetails] = useState('');
  const [isRetryingServer, setIsRetryingServer] = useState(false);
  const { state: bookingState, setStep: setBookingStep } = usePickupBooking();

  const openCatalogProduct = (productId: string, categoryId: string) => {
    setCatalogTarget({ productId, categoryId });
    const params = new URLSearchParams(window.location.search);
    params.set('tab', 'rates');
    params.set('categoryId', categoryId);
    params.set('materialId', productId);
    window.history.pushState(
      { ...window.history.state, customerCatalogProduct: true },
      '',
      `${window.location.pathname}?${params.toString()}${window.location.hash}`,
    );
    setActiveTab('rates');
  };

  const consumeCatalogProductIntent = useCallback((key: object | string) => {
    if (catalogTarget !== key) return;
    setCatalogTarget(null);
    const params = new URLSearchParams(window.location.search);
    params.delete('categoryId');
    params.delete('materialId');
    params.set('tab', 'rates');
    window.history.replaceState(
      { ...window.history.state, customerCatalogProduct: false },
      '',
      `${window.location.pathname}?${params.toString()}${window.location.hash}`,
    );
  }, [catalogTarget]);

  const handleMainNavigation = useCallback((tab: NavTab) => {
    if (tab === 'rates') {
      setCatalogTarget(null);
      const params = new URLSearchParams(window.location.search);
      params.delete('categoryId');
      params.delete('materialId');
      params.set('tab', 'rates');
      window.history.replaceState(
        { ...window.history.state, customerCatalogProduct: false },
        '',
        `${window.location.pathname}?${params.toString()}${window.location.hash}`,
      );
    }
    setActiveTab(tab);
  }, []);

  useEffect(() => {
    const handleHistoryNavigation = (event: PopStateEvent) => {
      if (event.state?.customerCatalogProduct) {
        const params = new URLSearchParams(window.location.search);
        const categoryId = params.get('categoryId');
        const productId = params.get('materialId');
        setCatalogTarget(categoryId && productId ? { categoryId, productId } : null);
        setActiveTab('rates');
      } else {
        setCatalogTarget(null);
        setActiveTab('home');
      }
    };
    window.addEventListener('popstate', handleHistoryNavigation);
    return () => window.removeEventListener('popstate', handleHistoryNavigation);
  }, []);

  // Monitor backend server health and network requests
  useEffect(() => {
    // Check health once on startup
    apiClient.checkHealth();

    const unsub = apiClient.onServerStatusChange((down, details) => {
      setIsServerDown(down);
      if (details) setServerErrorDetails(details);
    });

    return () => unsub();
  }, []);

  useEffect(() => {
    const clearPickupSession = () => {
      setMyPickups([]);
      setIsLoadingPickups(false);
      setPickupSocket(null);
    };
    window.addEventListener('aslikaata:auth-expired', clearPickupSession);
    return () => window.removeEventListener('aslikaata:auth-expired', clearPickupSession);
  }, []);

  const handleRetryServer = async () => {
    setIsRetryingServer(true);
    await apiClient.checkHealth();
    setIsRetryingServer(false);
  };

  const { location, isSheetOpen, closeSheet, setLocation } = useLocation();
  const { user, logout, isLoading: isAuthLoading, isAuthenticated, sessionExpiredMessage } = useAuth();

  // One authoritative request, socket, and disconnected-only fallback for pickup lists.
  const myPickupsRef = React.useRef<CustomerPickupRecord[]>([]);
  const pickupRequestRef = React.useRef<{ promise: Promise<boolean> } | null>(null);
  const pickupAbortRef = React.useRef<AbortController | null>(null);
  const pickupRefreshQueuedRef = React.useRef(false);
  const pickupLifecycleRef = React.useRef(0);
  const pickupTabActiveRef = React.useRef(false);

  useEffect(() => {
    myPickupsRef.current = myPickups;
  }, [myPickups]);

  const loadCustomerPickups = React.useCallback(async (silent = false): Promise<boolean> => {
    if (!isAuthenticated) return false;
    const runningRequest = pickupRequestRef.current;
    if (runningRequest) {
      pickupRefreshQueuedRef.current = true;
      return runningRequest.promise;
    }

    const generation = pickupLifecycleRef.current;
    if (!silent) setIsLoadingPickups(true);
    const task = (async () => {
      let succeeded = false;
      do {
        pickupRefreshQueuedRef.current = false;
        const controller = new AbortController();
        pickupAbortRef.current = controller;
        try {
          const res = await apiClient.get<PickupItemData[]>('/customer/pickups', undefined, controller.signal);
          if (generation !== pickupLifecycleRef.current) return false;
          if (res.success && Array.isArray(res.data)) {
            setMyPickups(res.data.map((pickup): CustomerPickupRecord => ({
              ...pickup,
              assignment: pickup.assignment
                ? { employeeName: pickup.assignment.employeeName, employeeCode: pickup.assignment.employeeCode, employeeVerified: pickup.assignment.employeeVerified, employeePhotoUrl: pickup.assignment.employeePhotoUrl ?? undefined }
                : undefined,
            })));
            succeeded = true;
          } else {
            succeeded = false;
          }
        } catch {
          succeeded = false;
        }
      } while (pickupRefreshQueuedRef.current && generation === pickupLifecycleRef.current);
      return succeeded;
    })();
    const request = { promise: task };
    pickupRequestRef.current = request;
    try {
      return await task;
    } finally {
      if (pickupRequestRef.current === request) {
        pickupRequestRef.current = null;
        pickupAbortRef.current = null;
        if (generation === pickupLifecycleRef.current && !silent) setIsLoadingPickups(false);
      }
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (currentStep !== 'app' || !isAuthenticated) {
      return;
    }

    const generation = ++pickupLifecycleRef.current;
    let socket: Socket | null = null;
    let disposed = false;
    let cleanupSocket: () => void = () => {};
    let connected = false;
    let initialLoadSucceeded = false;
    let failedFallbacks = 0;
    let fallbackTimer: number | undefined;
    const clearFallback = () => {
      if (fallbackTimer !== undefined) window.clearTimeout(fallbackTimer);
      fallbackTimer = undefined;
    };
    const shouldFallback = () => !connected && navigator.onLine && document.visibilityState === 'visible' &&
      (!initialLoadSucceeded || myPickupsRef.current.some((pickup) => !['COMPLETED', 'CANCELLED', 'FAILED'].includes(pickup.status)));
    const scheduleFallback = (delay = 15000) => {
      if (fallbackTimer !== undefined || !shouldFallback()) return;
      fallbackTimer = window.setTimeout(async () => {
        fallbackTimer = undefined;
        if (!shouldFallback()) return;
        const ok = await loadCustomerPickups(true);
        if (generation !== pickupLifecycleRef.current) return;
        if (ok) {
          initialLoadSucceeded = true;
          failedFallbacks = 0;
        } else {
          failedFallbacks += 1;
        }
        scheduleFallback(Math.min(15000 * (2 ** Math.min(failedFallbacks, 2)), 60000));
      }, delay);
    };
    const refreshVisible = () => {
      if (document.visibilityState !== 'visible' || !navigator.onLine) return;
      void loadCustomerPickups(true).then((ok) => {
        if (ok) initialLoadSucceeded = true;
      });
    };
    const refreshSocketSession = () => {
      if (navigator.onLine && document.visibilityState === 'visible') void apiClient.refreshSession();
    };
    const initializeSocket = async () => {
      const token = await apiClient.getValidAccessToken();
      if (disposed || !token) return;
      socket = io(getSocketBaseUrl(), {
        auth: { token: `Bearer ${token}` },
        transports: ['websocket', 'polling'],
        reconnectionAttempts: 10,
        reconnectionDelay: 1000,
        reconnectionDelayMax: 15000,
      });
      const activeSocket = socket;
      setPickupSocket(activeSocket);
      window.dispatchEvent(new CustomEvent('aslikaata:catalog-socket-state', { detail: { connected: activeSocket.connected } }));

    const onConnect = () => {
      connected = true;
      setPickupSocket(activeSocket);
      window.dispatchEvent(new CustomEvent('aslikaata:catalog-socket-state', { detail: { connected: true } }));
      window.dispatchEvent(new Event('aslikaata:catalog-reconcile'));
      clearFallback();
      refreshVisible();
    };
    const onDisconnect = (reason: string) => {
      connected = false;
      window.dispatchEvent(new CustomEvent('aslikaata:catalog-socket-state', { detail: { connected: false } }));
      if (reason === 'io server disconnect') refreshSocketSession();
      scheduleFallback();
    };
    const onConnectionError = () => {
      connected = false;
      window.dispatchEvent(new CustomEvent('aslikaata:catalog-socket-state', { detail: { connected: false } }));
      scheduleFallback();
    };
    const onPickupUpdate = () => refreshVisible();
    const onCatalogConfigurationChanged = (payload: { catalog?: string; revision?: number }) => {
      window.dispatchEvent(new CustomEvent('aslikaata:catalog-configuration-changed', { detail: payload }));
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        if (!activeSocket.connected) {
          void apiClient.getValidAccessToken().then((freshToken) => {
            if (!disposed && freshToken) {
              activeSocket.auth = { token: `Bearer ${freshToken}` };
              activeSocket.connect();
            }
          });
        }
        refreshVisible();
        scheduleFallback();
      } else clearFallback();
    };
    const onOnline = () => {
      if (!activeSocket.connected) {
        void apiClient.getValidAccessToken().then((freshToken) => {
          if (!disposed && freshToken) {
            activeSocket.auth = { token: `Bearer ${freshToken}` };
            activeSocket.connect();
          }
        });
      }
      refreshVisible();
      scheduleFallback();
    };
    const onOffline = () => clearFallback();
    const onTokenUpdated = async () => {
      const updatedToken = await apiClient.getAccessToken();
      if (disposed || !updatedToken) return;
      activeSocket.auth = { token: `Bearer ${updatedToken}` };
      connected = false;
      activeSocket.disconnect();
      if (navigator.onLine && document.visibilityState === 'visible') activeSocket.connect();
      scheduleFallback();
    };
    const onSessionExpired = () => refreshSocketSession();

    activeSocket.on('connect', onConnect);
    activeSocket.on('disconnect', onDisconnect);
    activeSocket.on('connect_error', onConnectionError);
    activeSocket.on('pickup.status_changed', onPickupUpdate);
    activeSocket.on('pickup.assigned', onPickupUpdate);
    activeSocket.on('pickup.completed', onPickupUpdate);
    activeSocket.on('catalog.configuration.changed', onCatalogConfigurationChanged);
    activeSocket.on('session.expired', onSessionExpired);
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('aslikaata:access-token-updated', onTokenUpdated);

    cleanupSocket = () => {
      activeSocket.off('connect', onConnect);
      activeSocket.off('disconnect', onDisconnect);
      activeSocket.off('connect_error', onConnectionError);
      activeSocket.off('pickup.status_changed', onPickupUpdate);
      activeSocket.off('pickup.assigned', onPickupUpdate);
      activeSocket.off('pickup.completed', onPickupUpdate);
      activeSocket.off('catalog.configuration.changed', onCatalogConfigurationChanged);
      activeSocket.off('session.expired', onSessionExpired);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('aslikaata:access-token-updated', onTokenUpdated);
    };

    void loadCustomerPickups(false).then((ok) => {
      if (generation !== pickupLifecycleRef.current) return;
      initialLoadSucceeded = ok;
      scheduleFallback();
    });
    };

    void initializeSocket().catch(() => {
      if (!disposed) scheduleFallback();
    });

    return () => {
      disposed = true;
      pickupLifecycleRef.current += 1;
      pickupRefreshQueuedRef.current = false;
      pickupAbortRef.current?.abort();
      pickupAbortRef.current = null;
      pickupRequestRef.current = null;
      clearFallback();
      cleanupSocket();
      if (socket) {
        socket.disconnect();
      }
    };
  }, [currentStep, isAuthenticated, loadCustomerPickups]);

  useEffect(() => {
    if (activeTab !== 'pickups') {
      pickupTabActiveRef.current = false;
      return;
    }
    if (pickupTabActiveRef.current || currentStep !== 'app' || !isAuthenticated) return;
    pickupTabActiveRef.current = true;
    void loadCustomerPickups(true);
  }, [activeTab, currentStep, isAuthenticated, loadCustomerPickups]);
  // Push notifications (native app only): refresh when one arrives while the app is open,
  // and open the pickup when the user taps one.
  useEffect(() => {
    const onReceived = (event: Event) => {
      const data = (event as CustomEvent<Record<string, string | undefined>>).detail;
      if (data?.audience === 'CUSTOMER') void loadCustomerPickups(true);
    };
    window.addEventListener(PUSH_RECEIVED_EVENT, onReceived);
    const offOpen = onPushOpen(async (data) => {
      if (data.audience !== 'CUSTOMER') return;
      if (!data.pickupId) return;
      const res = await apiClient.get<PickupDetailData>(`/customer/pickups/${data.pickupId}`);
      if (res.success && res.data) setSelectedPickupForDetails(res.data);
      else setActiveTab('pickups');
    });
    return () => {
      window.removeEventListener(PUSH_RECEIVED_EVENT, onReceived);
      offOpen();
    };
  }, [loadCustomerPickups]);

  useEffect(() => {
    if (isAuthLoading) return;
    let active = true;
    const restoreInitialRoute = async () => {
    try {
      const onboarded = localStorage.getItem('aslikaata_onboarded');
      const locationSet = localStorage.getItem('aslikaata_location_set');
      const storedLocationRaw = localStorage.getItem('aslikaata_customer_location');
      const storedTokens = await apiClient.getSessionTokens();
      let storedLocation: Partial<LocationData> | null = null;
      try {
        storedLocation = storedLocationRaw ? JSON.parse(storedLocationRaw) : null;
      } catch {
        storedLocation = null;
      }
      const hasStoredLocation = !!storedLocation &&
        Number.isFinite(storedLocation.latitude) &&
        Number.isFinite(storedLocation.longitude) &&
        !!storedLocation.city &&
        !!storedLocation.formattedAddress &&
        /^\d{6}$/.test(storedLocation.pincode || '');

      if (!active) return;
      if (onboarded !== 'true') {
        setCurrentStep('onboarding');
      } else if (locationSet !== 'true' || !hasStoredLocation) {
        // A stale completion flag must never skip location collection when the
        // actual pre-login location snapshot is missing or incomplete.
        setCurrentStep('location');
      } else if (!isAuthenticated || (!storedTokens.accessToken && !storedTokens.refreshToken)) {
        setCurrentStep('login');
      } else {
        setCurrentStep('app');
      }
    } catch {
      if (active) setCurrentStep('login');
    }
    };
    void restoreInitialRoute();
    return () => { active = false; };
  }, [isAuthLoading, isAuthenticated]);

  useEffect(() => {
    if (!sessionExpiredMessage) return;
    setCurrentStep('login');
    setActiveTab('home');
    setMyPickups([]);
    setSelectedPickupForDetails(null);
  }, [sessionExpiredMessage]);

  useEffect(() => {
    if (!isAuthLoading && isAuthenticated && !user?.fullName && currentStep === 'app') {
      setCurrentStep('personalize');
    }
  }, [isAuthLoading, isAuthenticated, user?.fullName, currentStep]);

  const handleOnboardingComplete = () => {
    try {
      localStorage.setItem('aslikaata_onboarded', 'true');
    } catch {}
    // Show the designed access screen first; location is requested only after
    // the customer explicitly selects Allow Current Location.
    setCurrentStep('location');
  };

  const handleLocationConfirmed = (selectedLoc: LocationData) => {
    try {
      localStorage.setItem('aslikaata_location_set', 'true');
    } catch {}
    setLocation(selectedLoc);

    if (isAuthenticated) {
      setCurrentStep('app');
    } else {
      setCurrentStep('login');
    }
  };

  const handleOtpSent = (phone: string, devOtp?: string) => {
    setPendingPhone(phone);
    setPendingDevOtp(devOtp ?? null);
    setReturningFromOtp(false);
    setCurrentStep('otp');
  };

  const handleEditMobile = () => {
    setReturningFromOtp(true);
    setCurrentStep('login');
  };

  const handleOtpVerified = (isNewUser: boolean) => {
    if (isNewUser) {
      setCurrentStep('personalize');
    } else {
      setCurrentStep('app');
    }
  };

  const handlePersonalizationComplete = () => {
    setCurrentStep('app');
  };

  const handleNativeBack = useCallback((event?: NativeBackEvent) => {
    if (currentStep === 'loading') return;
    const focused = document.activeElement as HTMLElement | null;
    if (focused?.matches('input:not([type="button"]):not([type="submit"]):not([type="checkbox"]):not([type="radio"]), textarea, select, [contenteditable="true"]')) {
      focused.blur();
      return;
    }

    const dialogs = Array.from(document.querySelectorAll<HTMLElement>('[role="dialog"][aria-modal="true"]'))
      .filter((dialog) => dialog.getClientRects().length > 0);
    const topDialog = dialogs.at(-1);
    if (topDialog) {
      topDialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
      return;
    }

    if (isSheetOpen) {
      closeSheet();
      return;
    }
    if (selectedPickupForDetails) {
      setSelectedPickupForDetails(null);
      return;
    }
    if (currentStep === 'otp') {
      handleEditMobile();
      return;
    }
    if (currentStep === 'personalize') {
      setCurrentStep('app');
      return;
    }
    if (currentStep === 'login') {
      setCurrentStep('location');
      return;
    }
    if (currentStep === 'location') {
      setCurrentStep('onboarding');
      return;
    }
    if (currentStep === 'onboarding') {
      const app = (window as NativeBackWindow).Capacitor?.Plugins?.App;
      if (app?.exitApp) void app.exitApp();
      return;
    }
    if (activeTab === 'request') {
      if (bookingState.step === 5) {
        setBookingStep(1);
        setActiveTab('pickups');
      } else {
        setActiveTab('home');
      }
      return;
    }
    if (activeTab === 'rates' && window.history.state?.customerCatalogProduct) {
      window.history.back();
      return;
    }
    if (activeTab !== 'home') {
      setActiveTab('home');
      return;
    }

    const app = (window as NativeBackWindow).Capacitor?.Plugins?.App;
    if (event?.canGoBack) window.history.back();
    else if (app?.exitApp) void app.exitApp();
  }, [activeTab, bookingState.step, closeSheet, currentStep, handleEditMobile, isSheetOpen, selectedPickupForDetails, setBookingStep]);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const app = (window as NativeBackWindow).Capacitor?.Plugins?.App;
    if (!app?.addListener) return;

    let active = true;
    let listener: { remove: () => void } | undefined;
    void app.addListener('backButton', handleNativeBack).then((handle) => {
      if (!active) void handle.remove();
      else listener = handle;
    }).catch(() => undefined);

    return () => {
      active = false;
      if (listener) void listener.remove();
    };
  }, [handleNativeBack]);

  // Global Server Down / Maintenance Screen
  if (isServerDown) {
    return (
      <ServerDownScreen
        onRetry={handleRetryServer}
        isRetrying={isRetryingServer}
        errorDetails={serverErrorDetails}
      />
    );
  }

  // Splash Loading
  if (currentStep === 'loading') {
    return (
      <div
        className="customer-screen relative w-full overflow-hidden bg-brand"
      >
        <Image
          src="/onboarding/launch-splash.webp"
          alt="ASLI KAATA — Real weight. Real value. Your scrap builds a cleaner tomorrow."
          fill
          preload
          sizes="(max-width: 430px) 100vw, 430px"
          style={{ objectFit: 'cover', objectPosition: 'center' }}
        />
      </div>
    );
  }

  // Phase 1: Onboarding Carousel Walkthrough (Image 1)
  if (currentStep === 'onboarding') {
    return <OnboardingCarousel onComplete={handleOnboardingComplete} />;
  }

  // Phase 2: Location Gate (Image 2 - Screens 1 & 2)
  if (currentStep === 'location') {
    return (
      <LocationPermissionScreen
        onLocationConfirmed={handleLocationConfirmed}
      />
    );
  }

  // Phase 3: Mobile Number Login (Image 2 - Screen 3)
  if (currentStep === 'login') {
    return (
      <LoginScreen
        onBack={() => setCurrentStep('location')}
        initialMobileNumber={pendingPhone}
        focusMobileOnMount={returningFromOtp}
        sessionMessage={sessionExpiredMessage}
        onOtpSent={handleOtpSent}
      />
    );
  }

  // Phase 3: 6-Digit OTP Verification (Image 2 - Screen 4)
  if (currentStep === 'otp') {
    return (
      <OtpVerificationScreen
        mobileNumber={pendingPhone}
        initialDevOtp={pendingDevOtp}
        onBack={handleEditMobile}
        onEditMobile={handleEditMobile}
        onSuccess={handleOtpVerified}
      />
    );
  }

  // Phase 3: Name Personalization (Image 2 - Screen 5)
  if (currentStep === 'personalize') {
    return (
      <PersonalizationScreen
        onBack={() => setCurrentStep('app')}
        onComplete={handlePersonalizationComplete}
      />
    );
  }

  // Phase 6: Live Pickup Details & Tracking (Image 4 Screens 1, 2, 3)
  if (selectedPickupForDetails) {
    return (
      <PickupDetailsScreen
        sharedSocket={pickupSocket}
        initialPickup={
          typeof selectedPickupForDetails === 'object'
            ? selectedPickupForDetails as PickupDetailData
            : null
        }
        pickupId={
          typeof selectedPickupForDetails === 'object'
            ? selectedPickupForDetails._id || selectedPickupForDetails.id
            : undefined
        }
        onBack={() => setSelectedPickupForDetails(null)}
        onPickupCancelled={() => {
          setSelectedPickupForDetails(null);
          loadCustomerPickups();
        }}
      />
    );
  }

  // Main App Shell (Phases 0, 4, 5, 6, 7)
  return (
    <div className="customer-screen w-full bg-canvas flex flex-col justify-between relative overflow-hidden">
      {/* Top App Bar with Location Chip (Hidden during booking wizard, rates, home overlay, and My Pickups) */}
      {activeTab !== 'request' && activeTab !== 'rates' && activeTab !== 'home' && activeTab !== 'pickups' && activeTab !== 'profile' && (
        <TopAppBar />
      )}

      {/* Main Content Area based on Tab */}
      <main id="main-content" data-booking={activeTab === 'request'} data-rates={activeTab === 'rates'} tabIndex={-1} className={`customer-main min-w-0 no-scrollbar ${activeTab === 'rates' || activeTab === 'request' || activeTab === 'home' ? 'p-0' : 'px-4 py-4 pb-6'}`}>
        {/* TAB 1: HOME (Screens 6 & 7) */}
        {activeTab === 'home' && (
          <div>
            <TopAppBar overlay />
            <HeroPromoCarousel
              onBookPickup={() => setActiveTab('request')}
            />

            <div className="px-4 pt-3">
              <NearbyPickupBanner pickups={myPickups} onOpenDetails={(pickup) => setSelectedPickupForDetails(pickup as CustomerPickupRecord)} />
            </div>

            <div className="space-y-4 px-4 py-4 pb-6">
            <TodayScrapRatesPreview
              onViewAll={() => {
                setCatalogTarget(null);
                setActiveTab('rates');
              }}
              onSelectProduct={(productId, categoryId) => {
                openCatalogProduct(productId, categoryId);
              }}
            />

            <OurApproachSection />

            {/* 4. Bulk Scrap Disposal Card: hidden for now (every order is a slot booking). Set SHOW_BULK_UI to bring it back. */}
            {SHOW_BULK_UI && (
              <BulkDisposalCard
                onBookBulk={() => setActiveTab('request')}
              />
            )}

            <footer className={footerStyles.footer}>
              <p className={footerStyles.signature}>
                <span>With love,</span>
                <span>from Asli Kaata.</span>
              </p>
            </footer>
            </div>
          </div>
        )}

        {/* TAB 2: SCRAP RATES CATALOG (Screen 8) */}
        {activeTab === 'rates' && (
          <ScrapRatesScreen
            areaName={location.areaName}
            initialCategoryId={catalogTarget?.categoryId}
            initialProductId={catalogTarget?.productId}
            navigationKey={catalogTarget}
            onNavigationIntentConsumed={consumeCatalogProductIntent}
          />
        )}

        {/* TAB 3: REQUEST PICKUP WIZARD (Image 3) */}
        {activeTab === 'request' && (
          <BookingWizardModal
            onClose={() => setActiveTab('home')}
            onGoToPickups={(pickup) => {
              setSelectedPickupForDetails(
                pickup && typeof pickup === 'object' ? pickup as ConfirmedPickupSnapshot : true,
              );
              setActiveTab('pickups');
            }}
            onGoToHome={() => setActiveTab('home')}
          />
        )}

        {/* TAB 4: MY PICKUPS HUB (Image 5) */}
        {activeTab === 'pickups' && (
          <MyPickupsScreen
            pickups={myPickups}
            isLoading={isLoadingPickups}
            onOpenPickupDetails={(pickup) => setSelectedPickupForDetails(pickup)}
            onRequestNewPickup={() => setActiveTab('request')}
          />
        )}

        {/* TAB 5: PROFILE & SETTINGS (Screen 10) */}
        {activeTab === 'profile' && (
          <ProfileScreen
            onLogout={() => {
              logout();
              setMyPickups([]);
              setIsLoadingPickups(false);
              setPickupSocket(null);
              setCurrentStep('login');
            }}
          />
        )}
      </main>

      {/* Persistent Bottom Navigation Bar */}
      {activeTab !== 'request' && <BottomNavbar activeTab={activeTab} onTabChange={handleMainNavigation} />}

      {/* Manual Locality Selection Bottom Sheet Modal */}
      <LocationBottomSheetModal
        isOpen={isSheetOpen}
        onClose={closeSheet}
        onSelectLocation={(newLoc) => setLocation(newLoc)}
      />
    </div>
  );
}

export default function Home() {
  return (
    <AuthProvider>
      <LocationProvider>
        <PickupBookingProvider>
          <CustomerApp />
        </PickupBookingProvider>
      </LocationProvider>
    </AuthProvider>
  );
}
