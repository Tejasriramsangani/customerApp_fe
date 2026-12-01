"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft, Bell, Check, ChevronRight, CreditCard, Edit3, Globe2,
  HelpCircle, Info, LogOut, MapPin, Plus, Trash2, UserRound, X,
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { useLocation } from "../../context/LocationContext";
import { apiClient, getApiErrorMessage } from "../../lib/api-client";
import {
  MAX_SAVED_ADDRESSES, SavedAddress, addressIdOf, addressSummary,
  addressTitle, addressToLocation, nextAddressLabel,
} from "../../lib/address-helpers";
import { useSavedAddresses } from "../location/useSavedAddresses";
import { AddAddressForm } from "./AddAddressForm";
import { PaymentMethodsPanel, PaymentPreference } from "./PaymentMethodsPanel";
import styles from "./ProfileScreen.module.css";

type Page = "root" | "addresses" | "address-form" | "edit" | "notifications" | "language" | "help" | "about";
type Sheet = "payment" | "logout" | "delete" | null;

interface Props { onLogout: () => void }

function Header({ title, onBack }: { title: string; onBack?: () => void }) {
  return <header className={styles.header}>
    {onBack ? <button type="button" className={styles.back} onClick={onBack} aria-label="Go back"><ArrowLeft /></button> : <span className={styles.headerSpacer} />}
    <h1>{title}</h1><span className={styles.headerSpacer} />
  </header>;
}

function Row({ icon: Icon, title, subtitle, onClick }: { icon: React.ElementType; title: string; subtitle?: string; onClick: () => void }) {
  return <button type="button" className={styles.row} onClick={onClick}>
    <span className={styles.rowIcon}><Icon /></span><span className={styles.rowCopy}><strong>{title}</strong>{subtitle && <small>{subtitle}</small>}</span><ChevronRight className={styles.chevron} />
  </button>;
}

function SheetView({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return <div className={styles.scrim} role="presentation" onMouseDown={e => e.target === e.currentTarget && onClose()}>
    <section className={styles.sheet} role="dialog" aria-modal="true" aria-label={title}>
      <div className={styles.sheetHandle} /><div className={styles.sheetTitle}><h2>{title}</h2><button type="button" onClick={onClose} aria-label="Close"><X /></button></div>{children}
    </section>
  </div>;
}

export const ProfileScreen: React.FC<Props> = ({ onLogout }) => {
  const { user, updateUser } = useAuth();
  const { location, setLocation } = useLocation();
  const { addresses, refresh } = useSavedAddresses();
  const [page, setPage] = useState<Page>("root");
  const [sheet, setSheet] = useState<Sheet>(null);
  const [editingAddress, setEditingAddress] = useState<SavedAddress | null>(null);
  const [deleteAddress, setDeleteAddress] = useState<SavedAddress | null>(null);
  const [name, setName] = useState(user?.fullName || "");
  const [email, setEmail] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [payment, setPayment] = useState<PaymentPreference | null>(null);

  useEffect(() => {
    void apiClient.get<{ fullName?: string; email?: string }>('/customer/profile').then(result => {
      if (!result.success || !result.data) return;
      const fullName = result.data.fullName || user?.fullName || "";
      setName(fullName); setEmail(result.data.email || ""); updateUser({ fullName });
    });
    void apiClient.get<PaymentPreference>('/customer/payment-preference').then(result => result.success && result.data && setPayment(result.data));
    // Hydrate once; the context updater is intentionally not a stable callback.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const primary = useMemo(() => addresses.find(a => a.isDefault) || addresses[0], [addresses]);
  const displayName = user?.fullName || name || "ASLI KAATA Customer";
  const initials = displayName.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]?.toUpperCase()).join("") || "AK";
  const mobile = user?.mobile ? `+91 ${user.mobile.replace(/^\+?91/, '')}` : "Mobile number unavailable";
  const addressText = primary ? addressSummary(primary) : location.formattedAddress || [location.areaName, location.city].filter(Boolean).join(', ') || "Add a pickup address";

  const saveProfile = async () => {
    if (name.trim().length < 2) { setError("Enter your full name."); return; }
    setSaving(true); setError("");
    const result = await apiClient.put<{ fullName?: string; email?: string }>('/customer/profile', { fullName: name.trim(), email: email.trim() || undefined });
    setSaving(false);
    if (!result.success) { setError(getApiErrorMessage(result.error, "Could not update your profile.")); return; }
    updateUser({ fullName: result.data?.fullName || name.trim() }); setPage("root");
  };

  const makePrimary = async (address: SavedAddress) => {
    const result = await apiClient.put(`/customer/addresses/${addressIdOf(address)}/primary`);
    if (result.success) { setLocation(addressToLocation(address)); await refresh(); }
  };
  const removeAddress = async () => {
    if (!deleteAddress) return;
    const result = await apiClient.delete(`/customer/addresses/${addressIdOf(deleteAddress)}`);
    if (result.success) await refresh();
    setDeleteAddress(null); setSheet(null);
  };

  if (page === "address-form") return <div className={styles.screen}><Header title={editingAddress ? "Edit address" : "Add address"} onBack={() => setPage("addresses")} /><div className={styles.formPage}><AddAddressForm initialAddress={editingAddress} defaultLabel={nextAddressLabel(addresses)} onCancel={() => setPage("addresses")} onSaved={async address => { await refresh(); if (address.isDefault) setLocation(addressToLocation(address)); setPage("addresses"); }} /></div></div>;

  if (page === "addresses") return <div className={styles.screen}><Header title="My Addresses" onBack={() => setPage("root")} /><div className={styles.pageBody}>
    <p className={styles.intro}>Choose the address used for new pickup requests.</p>
    <div className={styles.addressList}>{addresses.map(address => <article className={styles.addressCard} key={addressIdOf(address)}>
      <div className={styles.addressTop}><span className={styles.addressIcon}><MapPin /></span><div><div className={styles.addressName}>{addressTitle(address)} {address.isDefault && <span>Primary</span>}</div><p>{addressSummary(address)}</p>{address.landmark && <small>Landmark: {address.landmark}</small>}</div></div>
      <div className={styles.addressActions}>{!address.isDefault && <button type="button" onClick={() => void makePrimary(address)}><Check /> Make primary</button>}<button type="button" onClick={() => { setEditingAddress(address); setPage("address-form"); }}><Edit3 /> Edit</button>{addresses.length > 1 && <button type="button" className={styles.dangerText} onClick={() => { setDeleteAddress(address); setSheet("delete"); }}><Trash2 /> Delete</button>}</div>
    </article>)}</div>
    {addresses.length < MAX_SAVED_ADDRESSES && <button className={styles.primaryButton} type="button" onClick={() => { setEditingAddress(null); setPage("address-form"); }}><Plus /> Add new address</button>}
  </div>{sheet === "delete" && <SheetView title="Delete address?" onClose={() => setSheet(null)}><p className={styles.sheetCopy}>This removes only the saved address. Existing pickups are unchanged.</p><div className={styles.sheetButtons}><button onClick={() => setSheet(null)}>Keep address</button><button className={styles.dangerButton} onClick={() => void removeAddress()}>Delete</button></div></SheetView>}</div>;

  if (page === "edit") return <div className={styles.screen}><Header title="Edit Profile" onBack={() => setPage("root")} /><div className={styles.pageBody}><div className={styles.editAvatar}>{user?.avatarUrl ? <img src={user.avatarUrl} alt="Profile" /> : initials}</div><label className={styles.field}>Full name<input value={name} onChange={e => setName(e.target.value)} /></label><label className={styles.field}>Email address <span>Optional</span><input type="email" value={email} onChange={e => setEmail(e.target.value)} /></label><label className={styles.field}>Mobile number<input value={mobile} readOnly aria-readonly="true" /><small>Your verified login number cannot be changed here.</small></label>{error && <p className={styles.error}>{error}</p>}<button type="button" className={styles.primaryButton} disabled={saving} onClick={() => void saveProfile()}>{saving ? "Saving…" : "Save changes"}</button></div></div>;

  const informationPage = (title: string, content: React.ReactNode) => <div className={styles.screen}><Header title={title} onBack={() => setPage("root")} /><div className={styles.pageBody}>{content}</div></div>;
  if (page === "notifications") return informationPage("Notifications", <div className={styles.infoCard}><Bell /><div><strong>Pickup updates</strong><p>ASLI KAATA sends supported pickup and payment updates through your device. Notification permission can be managed in your phone settings.</p></div></div>);
  if (page === "language") return informationPage("Language", <div className={styles.selectionCard}><span><strong>English</strong><small>Current application language</small></span><Check /></div>);
  if (page === "help") return informationPage("Help & Support", <div className={styles.faqs}><article><strong>How is scrap weighed?</strong><p>Your executive records the actual digital weight and itemised value during collection.</p></article><article><strong>Where can I track a pickup?</strong><p>Open My Pickups to view its current stage, assigned executive, summary and receipt.</p></article><article><strong>Need more help?</strong><p>Support contact details are not configured in this build. Your pickup details remain available under My Pickups.</p></article></div>);
  if (page === "about") return informationPage("About ASLI KAATA", <div className={styles.about}><div className={styles.brandMark}>AK</div><h2>ASLI KAATA</h2><strong>Real Weight. Real Value.</strong><p>Transparent doorstep scrap collection with itemised digital weighing and accountable pickup records.</p></div>);

  return <div className={styles.screen}><Header title="My Profile" /><div className={styles.pageBody}>
    <section className={styles.identity}><button type="button" className={styles.editIdentity} onClick={() => setPage("edit")} aria-label="Edit profile"><Edit3 /></button><div className={styles.avatar}>{user?.avatarUrl ? <img src={user.avatarUrl} alt="Profile" /> : initials}</div><div className={styles.identityText}><h2>{displayName}</h2><p>{mobile}</p><button type="button" onClick={() => setPage("addresses")}><MapPin /> <span>{addressText}</span><ChevronRight /></button></div></section>
    <section><h2 className={styles.sectionTitle}>Account & Preferences</h2><div className={styles.group}><Row icon={UserRound} title="Personal details" subtitle="Name, email and login number" onClick={() => setPage("edit")} /><Row icon={MapPin} title="My addresses" subtitle={`${addresses.length} of ${MAX_SAVED_ADDRESSES} saved`} onClick={() => setPage("addresses")} /><Row icon={CreditCard} title="Payment preference" subtitle={payment?.method === 'UPI' ? `UPI · ${payment.upiId || ''}` : payment?.method === 'DONATE' ? 'Donation' : 'Cash'} onClick={() => setSheet("payment")} /><Row icon={Bell} title="Notifications" subtitle="Device pickup updates" onClick={() => setPage("notifications")} /><Row icon={Globe2} title="Language" subtitle="English" onClick={() => setPage("language")} /></div></section>
    <section><h2 className={styles.sectionTitle}>Support & Information</h2><div className={styles.group}><Row icon={HelpCircle} title="Help & Support" onClick={() => setPage("help")} /><Row icon={Info} title="About ASLI KAATA" onClick={() => setPage("about")} /></div></section>
    <button type="button" className={styles.logout} onClick={() => setSheet("logout")}><LogOut /> Log out</button>
  </div>
  {sheet === "payment" && <SheetView title="Payment preference" onClose={() => setSheet(null)}><PaymentMethodsPanel onSaved={value => setPayment(value)} /></SheetView>}
  {sheet === "logout" && <SheetView title="Log out?" onClose={() => setSheet(null)}><p className={styles.sheetCopy}>You will need to sign in again to manage pickups.</p><div className={styles.sheetButtons}><button onClick={() => setSheet(null)}>Cancel</button><button className={styles.dangerButton} onClick={onLogout}>Log out</button></div></SheetView>}
  </div>;
};
