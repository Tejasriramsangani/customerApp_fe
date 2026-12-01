"use client";

import { useCallback, useEffect, useState } from 'react';
import { apiClient } from '../../lib/api-client';

type AuthorizationView = { enabled: boolean; authorization: null | {
  purpose: 'ONLINE_PAYOUT_AUTHORIZATION' | 'CASH_RECEIPT_ACKNOWLEDGMENT'; status: string;
  amountPaise: number; maskedDestination: string | null;
  instruction: null | { state: string; dispatchEligible: boolean };
} };

type PaymentNotificationItem = {
  _id: string;
  purpose: string;
  channel: string;
  deliveryState: string;
  safeSummaryText: string | null;
  createdAt?: string;
};

export function CustomerTransactionAuthorizationStatus({ pickupId }: { pickupId: string }) {
  const [data, setData] = useState<AuthorizationView | null>(null);
  const [notifications, setNotifications] = useState<PaymentNotificationItem[]>([]);
  const load = useCallback(async () => {
    const [result, notifResult] = await Promise.all([
      apiClient.get<AuthorizationView>(`/customer/pickups/${encodeURIComponent(pickupId)}/transaction-authorization`),
      apiClient.get<PaymentNotificationItem[]>(`/customer/payment-notifications?pickupId=${encodeURIComponent(pickupId)}`),
    ]);
    if (result.success && result.data) setData(result.data);
    if (notifResult.success && Array.isArray(notifResult.data)) setNotifications(notifResult.data);
  }, [pickupId]);
  useEffect(() => { void Promise.resolve().then(load); }, [load]);
  if ((!data?.enabled || !data.authorization) && notifications.length === 0) return null;
  const row = data?.authorization ?? null;
  return <section className="mb-4 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950" aria-label="Transaction authorization status">
    {row && (
      <>
        <strong>{row.purpose === 'ONLINE_PAYOUT_AUTHORIZATION' ? 'Online payment authorization' : 'Cash receipt acknowledgment'}</strong>
        <p className="mt-1">₹{(row.amountPaise / 100).toFixed(2)}{row.maskedDestination ? ` · ${row.maskedDestination}` : ''}</p>
        <p>{row.status === 'COMMITTED' && row.purpose === 'ONLINE_PAYOUT_AUTHORIZATION'
          ? 'Payment authorized; transfer pending independent confirmation. This is not a payment receipt.'
          : row.status === 'COMMITTED' ? 'Cash receipt acknowledged with the customer code.'
            : row.status === 'EXPIRED' ? 'Your transaction authorization expired. Request a new completion code after reviewing the summary.'
              : row.status === 'INVALIDATED' ? 'Transaction details changed. Review and request a new code.'
                : 'Awaiting customer completion code verification.'}</p>
        {row.instruction && (
          <p>
            Payment instruction state: <strong>{row.instruction.state.replaceAll('_', ' ')}</strong>. Confirmation is recorded only after verified bank/provider evidence.
          </p>
        )}
      </>
    )}
    {notifications.length > 0 && (
      <div className="mt-2 border-t border-amber-200/80 pt-2 space-y-1">
        <strong className="block text-[11px]">Payment Updates</strong>
        {notifications.slice(0, 3).map((n) => (
          <p key={n._id} className="text-[11px] text-amber-900">
            {n.safeSummaryText || n.purpose.replaceAll('_', ' ')}
          </p>
        ))}
      </div>
    )}
    <button className="mt-2 text-emerald-800 underline" onClick={() => void load()}>Refresh payment authorization</button>
  </section>;
}
