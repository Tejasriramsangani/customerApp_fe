"use client";

import React, { useMemo, useState } from 'react';
import { Package } from 'lucide-react';
import { Button } from '../ui';
import { PickupCard, type PickupItemData } from './PickupCard';
import { EmptyCancelledState } from './EmptyCancelledState';

export type PickupTab = 'active' | 'completed' | 'cancelled';

interface MyPickupsScreenProps {
  pickups: PickupItemData[];
  isLoading: boolean;
  onOpenPickupDetails: (pickup: PickupItemData) => void;
  onRequestNewPickup: () => void;
}

const ACTIVE_STATUSES = new Set([
  'REQUESTED',
  'SCHEDULED',
  'ASSIGNED',
  'ON_THE_WAY',
  'ARRIVED',
  'VERIFIED',
  'IN_PROGRESS',
  'MEASURED',
  'SUMMARY_READY',
  'CUSTOMER_CONFIRMED',
  'PAYMENT_PENDING',
]);

const COMPLETED_STATUSES = new Set(['COMPLETED', 'SETTLED', 'OTP_VERIFIED', 'INVOICED']);
const CANCELLED_STATUSES = new Set(['CANCELLED', 'FAILED']);

export const MyPickupsScreen: React.FC<MyPickupsScreenProps> = ({
  pickups,
  isLoading,
  onOpenPickupDetails,
  onRequestNewPickup,
}) => {
  const [activeTab, setActiveTab] = useState<PickupTab>('active');
  const livePickups = useMemo<PickupItemData[]>(() => pickups.map((item) => ({
    ...item,
    id: item._id || item.id,
    pickupCode: item.pickupCode || '—',
    status: item.status || 'REQUESTED',
    scheduledDate: item.scheduledDate || '',
  })), [pickups]);
  const activeList = useMemo(() => livePickups.filter((p) => ACTIVE_STATUSES.has(p.status)), [livePickups]);
  const completedList = useMemo(() => livePickups.filter((p) => COMPLETED_STATUSES.has(p.status)), [livePickups]);
  const cancelledList = useMemo(() => livePickups.filter((p) => CANCELLED_STATUSES.has(p.status)), [livePickups]);

  const currentList = activeTab === 'active' ? activeList : activeTab === 'completed' ? completedList : cancelledList;

  return (
    <div className="min-h-screen bg-[#F6F8F6] pb-24">
      {/* Dedicated Centered Header (No location selector, notification icon, or refresh button) */}
      <header className="sticky top-0 z-20 bg-[#FEFEFE] border-b border-[#DCE7DF] pt-safe">
        <div className="h-13 flex items-center justify-center px-4">
          <h1 className="text-lg font-extrabold text-[#202B24] tracking-tight text-center">My Pickups</h1>
        </div>
      </header>

      <div className="p-3.5 space-y-3.5">
        {/* Compact Segmented Status Filter Tabs */}
        <div className="flex items-center p-1 bg-[#EAF4EC] rounded-2xl border border-[#DCE7DF]" role="tablist" aria-label="Pickup status filter">
          {(
            [
              ['active', 'Active', activeList.length],
              ['completed', 'Completed', completedList.length],
              ['cancelled', 'Cancelled', cancelledList.length],
            ] as Array<[PickupTab, string, number]>
          ).map(([id, label, count]) => {
            const selected = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setActiveTab(id)}
                className={`flex-1 py-2 px-2 text-xs font-bold rounded-xl transition-all cursor-pointer ${
                  selected
                    ? 'bg-[#1B5E3A] text-[#FEFEFE] shadow-2xs'
                    : 'text-[#5B7062] hover:text-[#202B24]'
                }`}
              >
                {label}
                <span aria-label={`${count} pickups`}> ({count})</span>
              </button>
            );
          })}
        </div>

        {/* List Content */}
        {isLoading ? (
          <div className="py-14 text-center text-[#74847A]">
            <div className="w-5 h-5 border-2 border-[#1B5E3A] border-t-transparent rounded-full animate-spin mx-auto mb-2" />
            <p className="text-xs font-medium">Loading your pickups…</p>
          </div>
        ) : currentList.length > 0 ? (
          <div className="space-y-3">
            {currentList.map((pickup) => (
              <PickupCard
                key={pickup.id}
                pickup={pickup}
                onClick={() => onOpenPickupDetails(pickup)}
              />
            ))}
          </div>
        ) : activeTab === 'cancelled' ? (
          <EmptyCancelledState />
        ) : (
          <div className="py-14 text-center space-y-3 bg-[#FEFEFE] rounded-2xl border border-[#DCE7DF] p-6">
            <div className="w-12 h-12 rounded-full bg-[#EAF4EC] text-[#1B5E3A] flex items-center justify-center mx-auto">
              <Package className="w-6 h-6" />
            </div>
            <div>
              <p className="text-sm font-bold text-[#202B24]">
                {activeTab === 'active' ? 'No active pickups' : 'No completed pickups yet'}
              </p>
              <p className="text-xs text-[#5B7062] mt-1">
                {activeTab === 'active'
                  ? 'Book a doorstep scrap pickup in under a minute.'
                  : 'Your completed pickups and receipts will appear here.'}
              </p>
            </div>
            {activeTab === 'active' && (
              <Button
                onClick={onRequestNewPickup}
                className="px-5 py-2.5 rounded-xl bg-[#1B5E3A] text-white text-xs font-bold cursor-pointer"
              >
                Request Pickup
              </Button>
            )}
          </div>
        )}
      </div>

    </div>
  );
};
