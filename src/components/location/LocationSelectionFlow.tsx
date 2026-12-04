"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Loader2,
  History,
  Plus,
  Search,
} from "lucide-react";
import { Button } from "../ui";
import viewportStyles from "./LocationViewport.module.css";
import styles from "./LocationSelectionFlow.module.css";
import { SavedAddressList } from "./SavedAddressList";
import { useSavedAddresses } from "./useSavedAddresses";
import { readRecentLocations, rememberLocation } from "../../lib/recent-locations";
import { LocationScreenHeader } from "./LocationScreenHeader";
import { useAuth } from "../../context/AuthContext";
import { LocationData, useLocation } from "../../context/LocationContext";
import {
  addressToLocation,
  nextAddressLabel,
  SavedAddress,
} from "../../lib/address-helpers";
import { DevicePosition } from "../../lib/location-access";
import { AddAddressForm, PickedPlace } from "../profile/AddAddressForm";
import { MapPinPicker } from "./MapPinPicker";
import { LocationSearchScreen } from "./LocationSearchScreen";
import { useLocationAccess } from "./useLocationAccess";
import { CurrentLocationIcon } from "./CurrentLocationIcon";
import { useLocationLayerBack } from "./LocationReviewDialog";

interface Props {
  onClose: () => void;
  onSelectLocation?: (location: LocationData) => void;
  initialHint?: string;
  mode?: "preLogin" | "account";
  requestCurrentLocationOnOpen?: boolean;
}
type View = "entry" | "search" | "map" | "details";

/** A local navigation flow using the existing auth/location contexts, maps and address form. */
export function LocationSelectionFlow({
  onClose,
  onSelectLocation,
  initialHint,
  mode = "account",
  requestCurrentLocationOnOpen = false,
}: Props) {
  const preLogin = mode === "preLogin";
  const { isLoading: authLoading } = useAuth();
  const { owner, addresses, loading: addressesPending, error: addressError, refresh } = useSavedAddresses(!preLogin);
  const { location, setLocation } = useLocation();
  const [purpose, setPurpose] = useState<"pickup" | "save">("pickup");
  const [recent, setRecent] = useState<{ scope: string; places: PickedPlace[] }>({ scope: "", places: [] });
  const [view, setView] = useState<View>("entry");
  const [searchFrom, setSearchFrom] = useState<"entry" | "map">("entry");
  const [mapFrom, setMapFrom] = useState<"entry" | "search">("entry");
  const [query, setQuery] = useState("");
  useLocationLayerBack(preLogin && !!query.trim(), () => setQuery(""));
  const [mapOpen, setMapOpen] = useState(false);
  const [detectOnOpen, setDetectOnOpen] = useState(false);
  const [target, setTarget] = useState<Partial<LocationData>>({});
  const [selected, setSelected] = useState<PickedPlace | null>(null);
  const [origin, setOrigin] = useState<DevicePosition | null>(null);
  const recentScope = owner || "guest";
  const previousRecentScope = useRef(recentScope);
  useEffect(() => {
    if (preLogin) {
      const timer = window.setTimeout(() => setRecent({ scope: "", places: [] }), 0);
      return () => window.clearTimeout(timer);
    }
    if (previousRecentScope.current !== recentScope) { try { sessionStorage.removeItem("aslikaata:recent:" + previousRecentScope.current); } catch {} previousRecentScope.current = recentScope; }
    const timer = window.setTimeout(() => setRecent({ scope: recentScope, places: readRecentLocations(recentScope) }), 0);
    return () => window.clearTimeout(timer);
  }, [preLogin, recentScope]);
  const activeOwner = useRef(owner);
  useEffect(() => {
    activeOwner.current = owner;
  }, [owner]);
  const access = useLocationAccess((position) => {
    setOrigin(position);
    setTarget(position);
    setDetectOnOpen(false);
    setMapOpen(true);
    setView("map");
    setMapFrom("entry");
  });
  const requestLocation = access.request;
  const initialLocationRequest = useRef(false);
  useEffect(() => {
    if (!requestCurrentLocationOnOpen || initialLocationRequest.current) return;
    initialLocationRequest.current = true;
    void requestLocation();
  }, [requestCurrentLocationOnOpen, requestLocation]);

  useEffect(() => () => { activeOwner.current = ""; }, []);

  const finish = (place: LocationData) => {
    const confirmed: LocationData = {
      ...place,
      source: "manual",
      houseNumber: place.houseNumber || "",
      landmark: place.landmark || "",
      addressId: place.addressId,
    };
    if (onSelectLocation) onSelectLocation(confirmed);
    else setLocation(confirmed);
    onClose();
  };
  const openSearch = (from: "entry" | "map") => {
    if (from === "entry") { setPurpose("pickup"); }
    setSearchFrom(from);
    if (preLogin) {
      setMapOpen(false);
      setView("entry");
      return;
    }
    setView("search");
  };
  const addAddress = () => {
    setPurpose("save");

    setTarget({ latitude: location.latitude, longitude: location.longitude });
    setDetectOnOpen(false);
    setMapFrom("entry");
    setMapOpen(true);
    setView("map");
  };
  const backMap = () => {
    if (mapFrom === "search") {
      setMapOpen(false);
      setView("search");
    } else {
      setMapOpen(false);
      setView("entry");
    }
  };
  const afterSaved = async (address: SavedAddress) => {
    if (activeOwner.current !== owner || !owner) return;
    await refresh();
    if (activeOwner.current === owner) finish(addressToLocation(address));
  };

  // Hide only the informational accuracy notice here; actionable errors remain visible.
  const accuracyNotice = "Your device returned an approximate location. Adjust the pin to your doorstep before confirming.";
  const visibleNotice = [access.error, initialHint].find((message) => message && message !== accuracyNotice);
  const currentLocationAction = (
    <button type="button" disabled={access.locating} aria-busy={access.locating} onClick={() => { setPurpose("pickup"); void access.request(); }} className={styles.action}>
      {access.permissionGranted ? <CurrentLocationIcon /> : <span className={styles.toggle} aria-hidden="true">{access.locating ? <Loader2 className="animate-spin" /> : <span />}</span>}
      <span>{preLogin
        ? access.locating ? "Detecting location..." : access.permissionGranted ? "Use Current Location" : "Turn on Location"
        : access.locating ? <>Detecting<br />location&hellip;</> : access.permissionGranted ? <>Use Current<br />Location</> : <>Turn on<br />Location</>}</span>
    </button>
  );
  const selectSearchPlace = (place: LocationData) => {
    if (!preLogin && place.latitude != null && place.longitude != null)
      setRecent({ scope: recentScope, places: rememberLocation(recentScope, { ...place, state: place.state || "", latitude: place.latitude, longitude: place.longitude }) });
    setTarget(place);
    setDetectOnOpen(false);
    setMapFrom(preLogin ? "entry" : searchFrom === "map" ? mapFrom : "search");
    setMapOpen(true);
    setView("map");
  };

  if (typeof document === "undefined") return null;
  return createPortal(
    <div
      className={`absolute inset-0 z-50 flex flex-col ${viewportStyles.screen} ${styles.screen} ${preLogin ? styles.preLogin : ""}`}
      role="dialog"
      aria-modal="true"
      aria-label="Select Your Location"
    >
      <LocationScreenHeader title="Select Your Location" onBack={onClose} backLabel="Back from location selection" />
      {preLogin ? (
        <LocationSearchScreen
          embedded
          query={query}
          onQueryChange={setQuery}
          onBack={onClose}
          bias={target.latitude != null && target.longitude != null ? { latitude: target.latitude, longitude: target.longitude } : undefined}
          locating={access.locating}
          onCurrentLocation={() => void access.request()}
          onSelect={selectSearchPlace}
          emptyState={<>
            <div className={`${styles.actions} ${styles.singleAction}`}>{currentLocationAction}</div>
            {visibleNotice && <p role="status" className={styles.warning}>{visibleNotice}</p>}
          </>}
        />
      ) : <>
        <div className={styles.searchSection}>
          <button type="button" onClick={() => openSearch("entry")} className={styles.search}><Search aria-hidden="true" /><span>Search an area or address</span></button>
        </div>
        <main className={styles.main}>
        <div className={styles.actions}>
          {currentLocationAction}
          <button type="button" onClick={addAddress} className={styles.action}><span className={styles.addIcon}><Plus aria-hidden="true" /></span><span>Add New<br />Address</span></button>
        </div>
        {visibleNotice && (
          <p
            role="status"
            className={styles.warning}
          >
            {visibleNotice}
          </p>
        )}
        <section aria-label="Saved addresses" className={styles.saved}>
          {addresses.length > 0 && <h3 className={styles.savedTitle}>SAVED ADDRESSES</h3>}
          {addressesPending && (
            <p
              role="status"
              className="flex items-center gap-2 text-sm text-slate-500"
            >
              <Loader2 className="w-4 h-4 animate-spin" />
              Loading your addresses…
            </p>
          )}
          {addressError && (
            <div role="alert" className="text-sm text-rose-700 space-y-2">
              <p>{addressError}</p>
              <Button variant="secondary" onClick={() => void refresh()}>
                Retry saved addresses
              </Button>
            </div>
          )}
          {!addressesPending && !addressError && addresses.length === 0 && (
            <div className={styles.empty}>
              {/* Bundled empty-location illustration; the adjacent text conveys the empty state. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/illustrations/location-empty.svg" alt="" width={640} height={360} className={styles.illustration} />
              <p className={styles.emptyCaption}>You don&rsquo;t have any saved addresses yet.</p>
              <h3 className={styles.emptyHeading}>Add a new address and<br />continue booking.</h3>
              <svg className={styles.underline} viewBox="0 0 200 14" aria-hidden="true"><path d="M3 11Q100-5 197 10Q100 3 3 14Z" fill="#FFC615" /></svg>
            </div>
          )}
          <SavedAddressList addresses={addresses} selectedId={location.addressId} onSelect={address => finish(addressToLocation(address))} />
        </section>
        {!authLoading && recent.scope === recentScope && recent.places.length > 0 && <section className={styles.saved} aria-label="Recently searched locations">
          <h3 className={styles.savedTitle}>RECENTLY SEARCHED</h3>
          <ul className={styles.addressList}>{recent.places.map((place) => <li key={place.latitude + ',' + place.longitude}>
            <button type="button" className={styles.addressCard} onClick={() => { setPurpose("pickup"); setTarget(place); setDetectOnOpen(false); setMapFrom("entry"); setMapOpen(true); setView("map"); }}>
              <span className={styles.iconContainer}><History className={styles.addressIcon} aria-hidden="true" /></span><span><span className={styles.addressLabel}>{place.areaName}</span><span className={styles.addressDetails}>{place.formattedAddress}</span></span>
            </button></li>)}</ul>
        </section>}
      </main>
      </>}
      {mapOpen && (
        <MapPinPicker
          inline
          active={view === "map"}
          latitude={target.latitude}
          longitude={target.longitude}
          currentPosition={origin}
          detectOnOpen={detectOnOpen}
          onClose={backMap}
          onSearch={() => openSearch("map")}
          onConfirm={(place) => {
            if (preLogin || purpose === "pickup") { finish({ ...place, source: "manual" }); return; }
            setSelected(place);
            setView("details");
          }}
        />
      )}
      {!preLogin && selected && (
        <section
          className={`absolute inset-0 z-[70] bg-canvas flex flex-col ${viewportStyles.screen} ${view === "details" ? "" : "hidden"}`}
          aria-label="Location Details"
        >
          <LocationScreenHeader title="Location Details" onBack={() => setView("map")} backLabel="Back to map" />
          <div className="flex-1 min-h-0 overflow-y-auto p-4 pb-safe">
            <AddAddressForm
              key={owner || "guest"}
              initialPlace={selected}
              defaultLabel={nextAddressLabel(addresses)}
              hideTitle
              onCancel={() => setView("map")}
              onEditPlace={() => { setTarget(selected); setDetectOnOpen(false); setMapOpen(true); setView("map"); }}
              onSaved={afterSaved}
              onSelected={
                owner
                  ? undefined
                  : (place) => finish({ ...place, source: "manual" })
              }
            />
            {!owner && (
              <p className="text-xs text-slate-500 mt-3">
                This confirms your pickup location on this device. Save it to
                your account after signing in.
              </p>
            )}
          </div>
        </section>
      )}
      {!preLogin && view === "search" && (
        <LocationSearchScreen
          query={query}
          onQueryChange={setQuery}
          onBack={() => setView(searchFrom)}
          bias={target.latitude != null && target.longitude != null ? { latitude: target.latitude, longitude: target.longitude } : undefined}
          locating={access.locating}
          onCurrentLocation={() => void access.request()}
          onSelect={selectSearchPlace}
        />
      )}
      {access.dialog}
    </div>,
    document.getElementById("customer-mobile-shell") || document.body,
  );
}
