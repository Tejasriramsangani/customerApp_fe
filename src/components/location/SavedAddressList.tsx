"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Home, Briefcase, MapPin, MoreVertical } from "lucide-react";
import { addressIdOf, addressTitle, addressSummary, addressToLocation, type SavedAddress } from "../../lib/address-helpers";
import { useLocation } from "../../context/LocationContext";
import { apiClient } from "../../lib/api-client";
import { AddAddressForm } from "../profile/AddAddressForm";
import { Button, DialogSurface } from "../ui";
import { LocationReviewDialog, useLocationLayerBack } from "./LocationReviewDialog";
import styles from "./LocationSelectionFlow.module.css";

export function SavedAddressList({ addresses, selectedId, onSelect }: {
  addresses: SavedAddress[]; selectedId?: string; onSelect: (address: SavedAddress) => void;
}) {
  const { location, setLocation } = useLocation();
  const [editHost, setEditHost] = useState<HTMLDivElement | null>(null);
  const [menu, setMenu] = useState<{ address: SavedAddress; top: number; left: number } | null>(null);
  const [editing, setEditing] = useState<SavedAddress | null>(null);
  const [deleting, setDeleting] = useState<SavedAddress | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const submitting = useRef(false);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const firstAction = useRef<HTMLButtonElement>(null);
  useLocationLayerBack(!!menu, () => setMenu(null));
  useLocationLayerBack(!!editing, () => setEditing(null));
  useEffect(() => { if (!menu) return; firstAction.current?.focus(); const previous = trigger.current; return () => { if (previous?.isConnected) previous.focus(); }; }, [menu]);
  const remove = async () => {
    if (!deleting || submitting.current) return;
    submitting.current = true; setBusy(true); setError("");
    try {
      const response = await apiClient.delete(`/customer/addresses/${encodeURIComponent(addressIdOf(deleting))}`);
      if (response.success) setDeleting(null);
      else setError("Could not delete this address. Please retry.");
    } catch { setError("Could not delete this address. Please retry."); }
    finally { submitting.current = false; setBusy(false); }
  };
  const ordered = selectedId ? [...addresses.filter(a => addressIdOf(a) === selectedId), ...addresses.filter(a => addressIdOf(a) !== selectedId)] : addresses;
  const editorPlace = useMemo(() => {
    if (!editing) return null;
    const picked = addressToLocation(editing);
    return picked.latitude != null && picked.longitude != null
      ? { ...picked, state: picked.state || "", latitude: picked.latitude, longitude: picked.longitude } : null;
  }, [editing]);
  return <>
    <ul className={styles.addressList}>{ordered.map(address => {
      const id = addressIdOf(address), Icon = address.label === "HOME" ? Home : address.label === "WORK" ? Briefcase : MapPin;
      return <li key={id} className={styles.addressRow}>
        <button type="button" className={styles.addressCard} aria-pressed={!!selectedId && id === selectedId} onClick={() => onSelect(address)}>
          <span className={styles.iconContainer}><Icon className={styles.addressIcon} aria-hidden="true" /></span>
          <span className={styles.addressContent}><span className={styles.addressLabel}>{addressTitle(address)}{selectedId === id && <span className={styles.selectedBadge}>SELECTED</span>}</span><span className={styles.addressDetails}>{addressSummary(address)}</span></span>
        </button>
        <button type="button" className={styles.menuTrigger} aria-label={`Address options for ${addressTitle(address)}`} aria-expanded={menu?.address === address} onClick={event => {
          event.stopPropagation(); trigger.current = event.currentTarget;
          const rect = event.currentTarget.getBoundingClientRect();
          const host = document.getElementById("customer-mobile-shell") || document.body;
          const bounds = host.getBoundingClientRect();
          const scale = bounds.width / host.offsetWidth || 1;
          setMenu(menu?.address === address ? null : {
            address,
            top: Math.max(12, Math.min((rect.bottom - bounds.top) / scale, host.clientHeight - 115)),
            left: Math.max(12, Math.min((rect.right - bounds.left) / scale - 150, host.clientWidth - 162)),
          });
        }}><MoreVertical aria-hidden="true" /></button>
      </li>;
    })}</ul>
    {typeof document !== "undefined" && menu && createPortal(<div className={styles.menuPortal}>
      <button type="button" className={styles.menuDismiss} aria-label="Close address menu" onClick={() => setMenu(null)} />
      <div className={styles.addressMenu} style={{ top: menu.top, left: menu.left }} role="group" aria-label="Address actions">
        <button type="button" ref={firstAction} onClick={() => { setEditing(menu.address); setMenu(null); }}>Edit</button>
        <button type="button" onClick={() => { setError(""); setDeleting(menu.address); setMenu(null); }}>Delete</button>
      </div>
    </div>, document.getElementById("customer-mobile-shell") || document.body)}
    {typeof document !== "undefined" && deleting && createPortal(<div className={styles.managementPortal}><LocationReviewDialog title="Delete address?" confirmLabel="Delete" editLabel="Cancel" busy={busy} onEdit={() => setDeleting(null)} onConfirm={() => void remove()}><p>{addressTitle(deleting)}: {addressSummary(deleting)}</p><p>This removes the saved address from your account.</p>{error && <p role="alert">{error}</p>}</LocationReviewDialog></div>, document.getElementById("customer-mobile-shell") || document.body)}
    {typeof document !== "undefined" && editing && createPortal(<div ref={setEditHost} className={styles.managementPortal}><div className="absolute inset-0 bg-black/50 flex items-center justify-center p-5" onClick={() => setEditing(null)}><DialogSurface label="Edit Address" onClose={() => setEditing(null)} className="w-full max-w-md max-h-full overflow-y-auto bg-white rounded-2xl p-4" onClick={e => e.stopPropagation()}>
      <h2 className="text-lg font-semibold">Edit Address</h2>
      {editorPlace ? <AddAddressForm portalContainer={editHost} initialAddress={editing} initialPlace={editorPlace} hideTitle onCancel={() => setEditing(null)} onSaved={(updated) => { const id = addressIdOf(updated); if (id === location.addressId || id === selectedId) setLocation(addressToLocation(updated)); setEditing(null); if (id === selectedId) onSelect(updated); }} /> : <><p className="text-sm my-3">This address has no valid map coordinates. Please manage it in your profile.</p><Button onClick={() => setEditing(null)}>Close</Button></>}
    </DialogSurface></div></div>, document.getElementById("customer-mobile-shell") || document.body)}
  </>;
}
