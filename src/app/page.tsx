"use client";

import React, { useState, useEffect } from 'react';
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
import { PickupBookingProvider } from '../context/PickupBookingContext';
import { BookingWizardModal } from '../components/booking/BookingWizardModal';
import { PickupDetailsScreen } from '../components/tracking/PickupDetailsScreen';
import { MyPickupsScreen } from '../components/pickups/MyPickupsScreen';
import { ProfileScreen } from '../components/profile/ProfileScreen';
import { ServerDownScreen } from '../components/common/ServerDownScreen';
import { apiClient } from '../lib/api-client';
import { SHOW_BULK_UI } from '../lib/booking-helpers';
import { onPushOpen, PUSH_RECEIVED_EVENT } from '../lib/push';
import { Scale, LogOut, Package, ArrowRight, RefreshCw, Calendar, Clock, Sparkles } from 'lucide-react';

type AppFlowStep = 'loading' | 'onboarding' | 'location' | 'login' | 'otp' | 'personalize' | 'app';

function CustomerApp() {
  const [currentStep, setCurrentStep] = useState<AppFlowStep>('loading');
  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [catalogTarget, setCatalogTarget] = useState<{ categoryId: string; productId: string } | null>(null);
  const [pendingPhone, setPendingPhone] = useState<string>('');
  const [pendingDevOtp, setPendingDevOtp] = useState<string | null>(null);
  const [returningFromOtp, setReturningFromOtp] = useState(false);
  const [selectedPickupForDetails, setSelectedPickupForDetails] = useState<any | null>(null);
  const [myPickups, setMyPickups] = useState<any[]>([]);
  const [isLoadingPickups, setIsLoadingPickups] = useState(false);
  const [isServerDown, setIsServerDown] = useState(false);
  const [serverErrorDetails, setServerErrorDetails] = useState('');
  const [isRetryingServer, setIsRetryingServer] = useState(false);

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

  const handleRetryServer = async () => {
    setIsRetryingServer(true);
    await apiClient.checkHealth();
    setIsRetryingServer(false);
  };

  const { location, isSheetOpen, closeSheet, setLocation } = useLocation();
  const { user, logout, isLoading: isAuthLoading, isAuthenticated } = useAuth();

  // `silent` = background refresh: no loading spinner on the My Pickups tab.
  const loadCustomerPickups = React.useCallback(async (silent = false) => {
    if (!silent) setIsLoadingPickups(true);
    try {
      const res = await apiClient.get('/customer/pickups');
      if (res.success && Array.isArray(res.data)) {
        setMyPickups(res.data);
      }
    } catch {
      // keep fallback
    } finally {
      if (!silent) setIsLoadingPickups(false);
    }
  }, []);

  // Keep the list fresh while the app is open, so the Home card appears the moment the executive arrives
  // (alongside the push notification): once on opening, when the app comes back to the front, and every
  // 15 seconds while a pickup is still open. No background polling when nothing is pending.
  const myPickupsRef = React.useRef<any[]>([]);
  myPickupsRef.current = myPickups;
  useEffect(() => {
    if (currentStep !== 'app' || !isAuthenticated) return;
    const FINISHED = ['COMPLETED', 'CANCELLED', 'FAILED'];
    void loadCustomerPickups(true);
    const timer = window.setInterval(() => {
      const pending = myPickupsRef.current.some((p) => !FINISHED.includes(p.status));
      if (pending && document.visibilityState === 'visible') void loadCustomerPickups(true);
    }, 15000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') void loadCustomerPickups(true);
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [currentStep, isAuthenticated, loadCustomerPickups]);

  // Push notifications (native app only): refresh when one arrives while the app is open,
  // and open the pickup when the user taps one.
  useEffect(() => {
    const onReceived = () => void loadCustomerPickups(true);
    window.addEventListener(PUSH_RECEIVED_EVENT, onReceived);
    const offOpen = onPushOpen(async (data) => {
      if (!data.pickupId) return;
      const res = await apiClient.get(`/customer/pickups/${data.pickupId}`);
      if (res.success && res.data) setSelectedPickupForDetails(res.data);
      else setActiveTab('pickups');
    });
    return () => {
      window.removeEventListener(PUSH_RECEIVED_EVENT, onReceived);
      offOpen();
    };
  }, [loadCustomerPickups]);

  useEffect(() => {
    if (activeTab === 'pickups') {
      loadCustomerPickups();
    }
  }, [activeTab, loadCustomerPickups]);

  useEffect(() => {
    try {
      const onboarded = localStorage.getItem('aslikaata_onboarded');
      const locationSet = localStorage.getItem('aslikaata_location_set');
      const storedLocationRaw = localStorage.getItem('aslikaata_customer_location');
      const storedToken = localStorage.getItem('aslikaata_customer_access_token');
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

      if (onboarded !== 'true') {
        setCurrentStep('onboarding');
      } else if (locationSet !== 'true' || !hasStoredLocation) {
        // A stale completion flag must never skip location collection when the
        // actual pre-login location snapshot is missing or incomplete.
        setCurrentStep('location');
      } else if (!storedToken) {
        setCurrentStep('login');
      } else {
        setCurrentStep('app');
      }
    } catch {
      setCurrentStep('onboarding');
    }
  }, []);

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

    const token = localStorage.getItem('aslikaata_customer_access_token');
    if (token) {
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
          src="/onboarding/launch-splash.png"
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
        initialPickup={
          typeof selectedPickupForDetails === 'object'
            ? selectedPickupForDetails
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
              <NearbyPickupBanner pickups={myPickups} onOpenDetails={(pickup) => setSelectedPickupForDetails(pickup)} />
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
          />
        )}

        {/* TAB 3: REQUEST PICKUP WIZARD (Image 3) */}
        {activeTab === 'request' && (
          <BookingWizardModal
            onClose={() => setActiveTab('home')}
            onGoToPickups={(pickup) => {
              setSelectedPickupForDetails(pickup || true);
              setActiveTab('pickups');
            }}
            onGoToHome={() => setActiveTab('home')}
          />
        )}

        {/* TAB 4: MY PICKUPS HUB (Image 5) */}
        {activeTab === 'pickups' && (
          <MyPickupsScreen
            onOpenPickupDetails={(pickup) => setSelectedPickupForDetails(pickup)}
            onRequestNewPickup={() => setActiveTab('request')}
          />
        )}

        {/* TAB 5: PROFILE & SETTINGS (Screen 10) */}
        {activeTab === 'profile' && (
          <ProfileScreen
            onLogout={() => {
              logout();
              setCurrentStep('login');
            }}
          />
        )}
      </main>

      {/* Persistent Bottom Navigation Bar */}
      {activeTab !== 'request' && <BottomNavbar activeTab={activeTab} onTabChange={setActiveTab} />}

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
