"use client";

import { Button, DialogSurface } from '../ui';
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Plus, X } from 'lucide-react';
import { SavedAddressList } from '../location/SavedAddressList';
import { useSavedAddresses } from '../location/useSavedAddresses';
import {
  MAX_SAVED_ADDRESSES,
  SavedAddress,
  addressIdOf,
  nextAddressLabel,
} from '../../lib/address-helpers';
import { isCompleteBookingAddress } from '../../lib/booking-helpers';
import { useLocation } from '../../context/LocationContext';
import { AddAddressForm, PickedPlace } from '../profile/AddAddressForm';

interface PickupAddressSelectorProps {
  /** The address currently chosen for this booking. */
  selectedId?: string;
  /** Called whenever the chosen address changes, including the automatic first choice. */
  onSelect: (address: SavedAddress) => void;
  /** Booking owns the add flow so it replaces its selector rather than stacking dialogs. */
  onAddNew?: () => void;
}


/** Shared saved-address presentation with the existing booking default selection. */
export const PickupAddressSelector: React.FC<PickupAddressSelectorProps> = ({ selectedId, onSelect, onAddNew }) => {
  const { location } = useLocation();
  const { addresses, loading, error, refresh } = useSavedAddresses();
  const [adding, setAdding] = useState(false);

  const onSelectRef = useRef(onSelect);
  const selectedRef = useRef(selectedId);
  useEffect(() => { onSelectRef.current = onSelect; selectedRef.current = selectedId; }, [onSelect, selectedId]);

  // Preserve the existing booking default choice without changing primary metadata.
  useEffect(() => {
    if (onAddNew) return;
    if (!addresses.length) return;
    const chosen = addresses.find(a => addressIdOf(a) === selectedRef.current) || addresses.find(a => a.isDefault) || addresses[0];
    onSelectRef.current(chosen);
  }, [addresses, onAddNew]);
  const handleSaved = async (saved: SavedAddress) => {
    setAdding(false); onSelectRef.current(saved); await refresh();
  };

  // The customer's current location, if it is a complete address, saves them retyping it for a first address.
  const currentPlace: PickedPlace | null = isCompleteBookingAddress(location)
    ? {
        areaName: location.areaName,
        city: location.city,
        state: location.state || '',
        pincode: location.pincode,
        formattedAddress: location.formattedAddress,
        latitude: location.latitude!,
        longitude: location.longitude!,
      }
    : null;

  if (loading) {
    return (
      <div className="space-y-2" aria-busy="true">
        <div className="h-4 w-28 rounded bg-slate-200 animate-pulse" />
        <div className="h-16 rounded-2xl bg-slate-100 animate-pulse" />
      </div>
    );
  }

  if (error && !addresses.length) return <div role="alert" className="text-sm text-rose-700"><p>{error}</p><Button onClick={() => void refresh()}>Retry saved addresses</Button></div>;

  // First address: no choice to make yet, just name it and save.
  if (addresses.length === 0) {
    if (onAddNew) return <Button type="button" onClick={onAddNew} className="w-full min-h-11 text-brand">+ Add New Address</Button>;
    return (
      <div className="space-y-2">
        <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Pickup address</h3>
        <p className="text-xs text-slate-500">Where should we collect your scrap? Save your address to continue.</p>
        <AddAddressForm
          onSaved={handleSaved}
          onCancel={() => undefined}
          initialPlace={currentPlace}
          defaultLabel="HOME"
          hideTitle
          hideCancel
        />
      </div>
    );
  }

  const canAdd = addresses.length < MAX_SAVED_ADDRESSES;

  return (
    <div className="space-y-2">
      {!onAddNew && <div className="flex items-center justify-between">
        <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Pickup address</h3>
        {canAdd && (
          <Button
            type="button"
            onClick={() => setAdding(true)}
            className="text-[11px] font-bold text-emerald-800 flex items-center gap-1 cursor-pointer hover:underline"
          >
            <Plus className="w-3.5 h-3.5" />
            Add new address
          </Button>
        )}
      </div>}

      <SavedAddressList addresses={addresses} selectedId={selectedId} onSelect={onSelect} />
      {onAddNew && canAdd && <Button type="button" onClick={onAddNew} className="flex w-full min-h-11 items-center justify-center gap-1 text-brand text-sm font-semibold"><Plus className="w-4 h-4" />Add New Address</Button>}

      {!canAdd && (
        <p className="text-[11px] text-slate-400">
          You can save up to {MAX_SAVED_ADDRESSES} addresses. Delete one in Profile → My Addresses to add another.
        </p>
      )}
      {error && <p className="text-[11px] font-semibold text-rose-600">⚠️ {error}</p>}

      {adding &&
        typeof document !== 'undefined' &&
        createPortal(
        <div className="fixed inset-0 z-50 bg-black/60  flex items-end sm:items-center justify-center animate-in fade-in">
          <DialogSurface onClose={() => setAdding(false)} label="Add New Address" className="customer-modal-panel bg-white w-full max-w-md rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl max-h-[88vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-lg font-bold text-slate-900">Add New Address</h3>
              <Button
                type="button"
                onClick={() => setAdding(false)}
                className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </Button>
            </div>
            <AddAddressForm
              onSaved={handleSaved}
              onCancel={() => setAdding(false)}
              defaultLabel={nextAddressLabel(addresses)}
              hideTitle
            />
          </DialogSurface>
        </div>,
        document.getElementById('customer-mobile-shell') || document.body,
        )}
    </div>
  );
};
