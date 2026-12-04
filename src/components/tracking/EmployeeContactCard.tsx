"use client";

import React, { useState } from 'react';
import { BadgeCheck, Phone } from 'lucide-react';

export interface EmployeeInfo {
  employeeName: string;
  employeeCode?: string;
  employeeVerified?: boolean;
  employeePhone?: string;
  employeePhotoUrl?: string | null;
}

interface EmployeeContactCardProps {
  employee?: EmployeeInfo | null;
  hideCall?: boolean;
}

export const EmployeeContactCard: React.FC<EmployeeContactCardProps> = ({ employee, hideCall = false }) => {
  const [failedPhotoUrl, setFailedPhotoUrl] = useState<string | null>(null);
  if (!employee) return null;

  const phone = employee.employeePhone;
  const name = employee.employeeName || 'Pickup Executive';
  const photoUrl =
    employee.employeePhotoUrl && employee.employeePhotoUrl !== failedPhotoUrl
      ? employee.employeePhotoUrl
      : '/illustrations/smiling-courier-green-avatar.webp';

  return (
    <section aria-label="Your pickup executive" className="w-full rounded-2xl border border-[#DCE7DF] bg-[#FEFEFE] p-3.5 space-y-2.5">
      <h2 className="text-sm font-bold text-[#202B24] tracking-tight">Your pickup executive</h2>
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="shrink-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={photoUrl}
              onError={() => setFailedPhotoUrl(employee.employeePhotoUrl || null)}
              alt={`${name}, your pickup executive`}
              className="w-14 h-14 rounded-full border-2 border-[#DCE7DF] bg-[#EAF4EC] object-cover"
            />
          </div>

          <div className="min-w-0">
            <p className="text-sm font-bold text-[#202B24] truncate">{name}</p>
            <p className="text-xs font-medium text-[#5B7062]">Assigned to your pickup</p>
            {employee.employeeCode && <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-[#5B7062]">
              <span>Employee ID: <strong className="font-mono text-[#304A39]">{employee.employeeCode}</strong></span>
              {employee.employeeVerified && <span className="inline-flex items-center gap-1 font-semibold text-[#1B5E3A]"><BadgeCheck className="h-3.5 w-3.5" />Verified</span>}
            </p>}
          </div>
        </div>

        {phone && !hideCall && (
          <a
            href={`tel:${phone}`}
            aria-label={`Call ${name}`}
            className="w-11 h-11 rounded-full bg-[#1B5E3A] hover:bg-[#154b2e] text-white flex items-center justify-center shrink-0 active:scale-95 transition"
          >
            <Phone className="w-4 h-4 fill-white stroke-none" />
          </a>
        )}
      </div>
    </section>
  );
};
