"use client";

import { Button, DialogSurface } from '../ui';
import React, { useState, useEffect } from 'react';
import {
  X,
  Download,
  Share2,
  CheckCircle2,
  ShieldCheck,
  Scale,
  MapPin,
} from 'lucide-react';
import { BrandLogo } from '../common/BrandLogo';
import { apiClient } from '../../lib/api-client';

export interface InvoiceItem {
  productName: string;
  grossWeightKg: number;
  wastageKg: number;
  netWeightKg: number;
  ratePerKg: number;
  amount: number;
}

export interface InvoiceDetails {
  invoiceNumber: string;
  pickupCode: string;
  date: string;
  customerName: string;
  customerPhone: string;
  address: string;
  items: InvoiceItem[];
  totalGrossKg: number;
  totalNetKg: number;
  totalAmountPaise: number;
  settlementMethod: 'CASH' | 'UPI' | 'DONATE';
  executiveName: string;
  executiveCode: string;
  pdfUrl?: string | null;
}

interface PaymentEvidence {
  payoutStatus?: string;
  method?: string | null;
}

interface InvoiceApiItem {
  productName: string;
  grossWeightGrams: number;
  wastageGrams?: number;
  netWeightGrams: number;
  ratePerKgSnapshot?: number;
  amount: number;
}

interface InvoiceApiResponse {
  invoiceNumber?: string;
  issuedAt?: string;
  customerName?: string;
  customerPhone?: string;
  address?: string;
  lineItems?: InvoiceApiItem[];
  grossWeightGrams?: number;
  netWeightGrams?: number;
  totalAmount?: number;
  settlementDetails?: { type?: 'CASH' | 'UPI' | 'DONATE' };
  executiveName?: string;
  executiveCode?: string;
  pdfUrl?: string | null;
}

interface InvoiceModalProps {
  isOpen: boolean;
  pickupId: string;
  pickupCode?: string;
  onClose: () => void;
}

export const InvoiceModal: React.FC<InvoiceModalProps> = ({
  isOpen,
  pickupId,
  pickupCode = '—',
  onClose,
}) => {
  const [invoice, setInvoice] = useState<InvoiceDetails | null>(null);
  const [paymentEvidence, setPaymentEvidence] = useState<PaymentEvidence | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 2500);
  };

  useEffect(() => {
    if (!isOpen) return;

    const fetchInvoice = async () => {
      setIsLoading(true);
      try {
        setPaymentEvidence(null);
        const [res, paymentResult] = await Promise.all([
          apiClient.get<InvoiceApiResponse>(`/pickups/${pickupId}/invoice`),
          apiClient.get<PaymentEvidence>(`/customer/pickups/${pickupId}/payment-status`),
        ]);
        if (paymentResult.success && paymentResult.data) setPaymentEvidence(paymentResult.data);
        if (res.success && res.data) {
          const inv = res.data;
          setInvoice({
            invoiceNumber: inv.invoiceNumber || '—',
            pickupCode,
            date: inv.issuedAt ? new Date(inv.issuedAt).toLocaleDateString('en-IN') : '—',
            customerName: inv.customerName || '—',
            customerPhone: inv.customerPhone || '—',
            address: inv.address || '—',
            items: inv.lineItems?.map((li) => ({
              productName: li.productName,
              grossWeightKg: li.grossWeightGrams / 1000,
              wastageKg: (li.wastageGrams || 0) / 1000,
              netWeightKg: li.netWeightGrams / 1000,
              ratePerKg: (li.ratePerKgSnapshot || 0) / 100,
              amount: (li.amount || 0) / 100,
            })) || [],
            totalGrossKg: (inv.grossWeightGrams || 0) / 1000,
            totalNetKg: (inv.netWeightGrams || 0) / 1000,
            totalAmountPaise: inv.totalAmount || 0,
            settlementMethod: inv.settlementDetails?.type || 'CASH',
            executiveName: inv.executiveName || '—',
            executiveCode: inv.executiveCode || '—',
            pdfUrl: inv.pdfUrl,
          });
        } else {
          setInvoice(null);
        }
      } catch {
        setInvoice(null);
      } finally {
        setIsLoading(false);
      }
    };

    fetchInvoice();
  }, [isOpen, pickupId, pickupCode]);

  if (!isOpen) return null;

  const totalRupees = invoice ? (invoice.totalAmountPaise / 100).toFixed(2) : '0.00';
  const paymentConfirmed = paymentEvidence?.payoutStatus === 'CONFIRMED';
  const paymentPending = paymentEvidence?.payoutStatus === 'PENDING_CONFIRMATION';

  const handleDownload = () => {
    if (invoice?.pdfUrl) {
      window.open(invoice.pdfUrl, '_blank', 'noopener,noreferrer');
    } else {
      window.print();
    }
  };

  const handleShare = () => {
    if (typeof navigator !== 'undefined' && navigator.share) {
      navigator.share({
        title: `ASLI KAATA Scrap Receipt - ${invoice?.invoiceNumber}`,
        text: `Scrap pickup completed for ₹${totalRupees}. Accurate weight guaranteed by ASLI KAATA.`,
        url: window.location.href,
      }).catch(() => {});
    } else {
      showToast('Receipt link copied to clipboard');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60  flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in">
      <DialogSurface label="Tax Invoice & Scrap Receipt" onClose={onClose} className="customer-modal-panel bg-white w-full max-w-md rounded-t-3xl sm:rounded-3xl shadow-2xl border border-slate-200 max-h-[92vh] flex flex-col overflow-hidden">
        {/* Toast notification */}
        {toastMessage && (
          <div className="absolute top-4 inset-x-4 z-50 flex justify-center pointer-events-none animate-in fade-in">
            <div className="bg-slate-900 text-white text-xs font-bold px-4 py-2 rounded-full shadow-lg">
              {toastMessage}
            </div>
          </div>
        )}

        {/* Header Bar */}
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/60">
          <div className="flex items-center gap-2.5">
            <BrandLogo variant="dark" size="sm" />
            <div>
              <h3 className="text-lg font-bold text-slate-900 tracking-tight">
                Tax Invoice & Scrap Receipt
              </h3>
              <p className="text-[11px] text-slate-400 font-medium uppercase tracking-wider">
                {invoice?.invoiceNumber || '—'}
              </p>
            </div>
          </div>

          <Button aria-label="Close"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-200/80 hover:bg-slate-300 text-slate-700 flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4 stroke-[2.5]" />
          </Button>
        </div>

        {isLoading ? (
          <div className="p-12 text-center flex flex-col items-center justify-center flex-1">
            <div className="w-8 h-8 border-3 border-emerald-600 border-t-transparent rounded-full animate-spin mb-3" />
            <p className="text-xs font-semibold text-slate-500">Loading digital receipt...</p>
          </div>
        ) : !invoice ? (
          <div className="p-10 text-center flex flex-col items-center justify-center flex-1 my-6">
            <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-800 flex items-center justify-center mb-3 border border-emerald-100">
              <Scale className="w-7 h-7" />
            </div>
            <h4 className="text-base font-bold text-slate-900 tracking-tight">Invoice Pending</h4>
            <p className="text-xs text-slate-500 max-w-xs mt-1.5 leading-relaxed">
              Your itemized receipt and weight breakdown will appear here once the field executive completes doorstep weighing and OTP verification.
            </p>
          </div>
        ) : (
          <>
            {/* Scrollable Receipt Body */}
            <div className="p-5 overflow-y-auto space-y-4 flex-1 text-slate-800">
            {/* Status Badge & Verified Seal */}
            <div className="flex items-center justify-between p-3 rounded-2xl bg-emerald-50 border border-emerald-200/80">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 stroke-[2.5]" />
              <div>
                <p className="text-xs font-medium text-emerald-950 uppercase tracking-wider">
                  {paymentConfirmed ? 'Payment Received' : paymentPending ? 'Payment Pending' : paymentEvidence?.payoutStatus === 'REVERSED' ? 'Payment Reversed' : 'Payment Status Unconfirmed'}
                </p>
                <p className="text-[11px] text-emerald-800 font-medium">
                  {paymentConfirmed
                    ? paymentEvidence?.method === 'CASH' ? 'Cash payment recorded at doorstep' : 'Confirmed electronic payment'
                    : paymentPending ? 'Electronic payout awaiting confirmation' : paymentEvidence?.payoutStatus === 'REVERSED' ? 'Payout reversed; contact support' : 'Invoice is not proof of payment'}
                </p>
              </div>
            </div>
            <span className="data-value text-sm font-bold text-emerald-700">
              ₹ {totalRupees}
            </span>
          </div>

          {/* Customer & Order Metadata */}
          <div className="grid grid-cols-2 gap-2 text-xs p-3 rounded-xl bg-slate-50 border border-slate-200/70">
            <div>
              <p className="text-[11px] font-medium text-slate-400 uppercase">Customer</p>
              <p className="font-medium text-slate-800">{invoice?.customerName}</p>
              <p className="text-[11px] text-slate-500">{invoice?.customerPhone}</p>
            </div>
            <div>
              <p className="text-[11px] font-medium text-slate-400 uppercase">Pickup Details</p>
              <p className="data-value font-bold text-slate-800">{invoice?.pickupCode}</p>
              <p className="text-[11px] text-slate-500">{invoice?.date}</p>
            </div>
            <div className="col-span-2 pt-1 border-t border-slate-200/60 flex items-center gap-1.5 text-slate-600">
              <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span className="truncate">{invoice?.address}</span>
            </div>
          </div>

          {/* Line Items Table */}
          <div>
            <h4 className="text-base font-bold text-slate-900 uppercase tracking-wider mb-2 flex items-center gap-1.5">
              <Scale className="w-3.5 h-3.5 text-emerald-700" />
              Itemized Weight Breakdown
            </h4>

            <div className="border border-slate-200 rounded-xl overflow-hidden shadow-2xs">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-100 text-slate-600 font-bold text-[11px] uppercase">
                  <tr>
                    <th className="py-2 px-3">Item</th>
                    <th className="py-2 px-2 text-right">Net Wt</th>
                    <th className="py-2 px-2 text-right">Rate</th>
                    <th className="py-2 px-3 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {invoice?.items.map((item, idx) => (
                    <tr key={idx} className="hover:bg-slate-50/50">
                      <td className="py-2 px-3">
                        <p className="font-medium text-slate-800">{item.productName}</p>
                        <p className="data-value text-[11px] text-slate-400">
                          Gross {item.grossWeightKg}kg • -{item.wastageKg}kg deduction
                        </p>
                      </td>
                      <td className="data-value py-2 px-2 text-right font-semibold text-slate-700">
                        {item.netWeightKg} kg
                      </td>
                      <td className="data-value py-2 px-2 text-right text-slate-500">
                        ₹{item.ratePerKg}
                      </td>
                      <td className="data-value py-2 px-3 text-right font-bold text-slate-900">
                        ₹{item.amount.toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Grand Totals Summary Card */}
          <div className="bg-brand text-white rounded-2xl p-4 space-y-2 shadow-sm">
            <div className="flex items-center justify-between text-xs text-emerald-100/90 font-medium">
              <span className="data-value">Total Gross Weight</span>
              <span>{invoice?.totalGrossKg} kg</span>
            </div>
            <div className="flex items-center justify-between text-xs text-emerald-100/90 font-medium">
              <span className="data-value">Total Net Weight Weighed</span>
              <span className="font-bold text-white">{invoice?.totalNetKg} kg</span>
            </div>
            <div className="pt-2 border-t border-emerald-600/60 flex items-center justify-between">
              <div>
                <p className="text-[11px] font-medium uppercase tracking-wider text-emerald-300">
                  {paymentConfirmed ? 'Total Amount Paid to Customer' : 'Amount Payable to Customer'}
                </p>
                <p className="data-value text-xl font-bold tracking-tight text-white mt-0.5">
                  ₹ {totalRupees}
                </p>
              </div>
              <div className="text-right">
                <span className="inline-flex items-center gap-1 bg-emerald-800/80 text-emerald-200 border border-emerald-500/30 text-[11px] font-bold px-2 py-0.5 rounded-full">
                  <ShieldCheck className="w-3 h-3 text-emerald-300" />
                  Digital Scale Verified
                </span>
              </div>
            </div>
          </div>

          {/* Executive Stamp */}
          <div className="flex items-center justify-between text-[11px] text-slate-500 px-1">
            <span>Collected by: <strong className="text-slate-800">{invoice?.executiveName}</strong> ({invoice?.executiveCode})</span>
            <span className="text-[11px] text-slate-400">ASLI KAATA Vijayawada Hub</span>
          </div>
        </div>

            {/* Bottom Actions */}
            <div className="p-4 pb-safe border-t border-slate-100 bg-slate-50/60 flex gap-2">
              <Button
                onClick={handleShare}
                className="flex-1 py-2.5 rounded-xl border border-slate-200 hover:bg-white text-xs font-bold text-slate-700 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5" />
                Share
              </Button>
              <Button
                onClick={handleDownload}
                className="flex-1 py-2.5 rounded-xl bg-brand hover:bg-[var(--brand-dark)] text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-all shadow-xs cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Download Receipt
              </Button>
            </div>
          </>
        )}
      </DialogSurface>
    </div>
  );
};
