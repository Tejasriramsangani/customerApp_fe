"use client";

import React from 'react';
import { CalendarCheck2, Check, ClipboardCheck, UserCheck } from 'lucide-react';

export type PickupLifecycleStatus =
  | 'REQUESTED'
  | 'SCHEDULED'
  | 'ASSIGNED'
  | 'ON_THE_WAY'
  | 'ARRIVED'
  | 'VERIFIED'
  | 'IN_PROGRESS'
  | 'MEASURED'
  | 'SUMMARY_READY'
  | 'CUSTOMER_CONFIRMED'
  | 'SETTLED'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'FAILED';

const PRE_ASSIGNMENT_STAGES = new Set(['REQUESTED', 'SCHEDULED']);

const MILESTONES = [
  { key: 'REQUESTED', label: 'Requested', Icon: ClipboardCheck },
  { key: 'SCHEDULED', label: 'Scheduled', Icon: CalendarCheck2 },
  { key: 'ASSIGNED', label: 'Assigned', Icon: UserCheck },
] as const;

export const LifecycleStepper: React.FC<{ status: PickupLifecycleStatus | string }> = ({ status }) => {
  // Automatically remove progress indicator once employee is assigned or pickup is terminal
  if (!PRE_ASSIGNMENT_STAGES.has(status)) return null;

  const activeIndex = status === 'SCHEDULED' ? 1 : 0;

  return (
    <div className="w-full rounded-2xl border border-[#DCE7DF] bg-[#FEFEFE] px-4 py-3" aria-label="Pickup progress">
      <div className="flex items-center justify-between gap-2">
        {MILESTONES.map((m, idx) => {
          const isDone = idx < activeIndex;
          const isCurrent = idx === activeIndex;
          const Icon = m.Icon;

          return (
            <React.Fragment key={m.key}>
              <div className="flex flex-col items-center gap-1 min-w-0">
                <div
                  className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors ${
                    isDone
                      ? 'bg-[#1B5E3A] text-white'
                      : isCurrent
                        ? 'bg-[#1B5E3A] text-white ring-4 ring-[#EAF4EC]'
                        : 'bg-[#F6F8F6] text-[#74847A] border border-[#DCE7DF]'
                  }`}
                >
                  {isDone ? <Check className="w-4 h-4 stroke-[2.5]" /> : <Icon className="w-4 h-4" />}
                </div>
                <span
                  className={`text-[11px] font-bold truncate ${
                    isDone || isCurrent ? 'text-[#202B24]' : 'text-[#74847A]'
                  }`}
                >
                  {m.label}
                </span>
              </div>

              {idx < MILESTONES.length - 1 && (
                <div className="flex-1 h-0.5 rounded-full bg-[#DCE7DF] -mt-4 overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 ${
                      idx < activeIndex ? 'w-full bg-[#1B5E3A]' : 'w-0'
                    }`}
                  />
                </div>
              )}
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
};
