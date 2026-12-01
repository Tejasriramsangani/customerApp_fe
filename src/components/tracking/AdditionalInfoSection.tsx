"use client";

import React from 'react';
import { MessageSquare, Wrench } from 'lucide-react';

interface AdditionalInfoSectionProps {
  initialTools?: string[];
  initialRemarks?: string;
}

export const AdditionalInfoSection: React.FC<AdditionalInfoSectionProps> = ({
  initialTools = [],
  initialRemarks = '',
}) => {
  const hasTools = initialTools.length > 0;
  const trimmedRemarks = initialRemarks.trim();
  const hasRemarks = trimmedRemarks.length > 0;

  // Hide empty section entirely so customers are not encouraged to edit read-only fields
  if (!hasTools && !hasRemarks) return null;

  return (
    <section aria-label="Additional Information" className="w-full rounded-2xl border border-[#DCE7DF] bg-[#FEFEFE] p-3.5 space-y-3">
      <h2 className="text-sm font-bold text-[#202B24] tracking-tight">Additional Information</h2>

      {hasTools && (
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#5B7062]">
            <Wrench className="w-3.5 h-3.5 text-[#1B5E3A]" />
            <span>Tools &amp; Equipment</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {initialTools.map((tool) => (
              <span
                key={tool}
                className="inline-flex items-center rounded-lg bg-[#EAF4EC] px-2.5 py-1 text-xs font-semibold text-[#1B5E3A]"
              >
                {tool}
              </span>
            ))}
          </div>
        </div>
      )}

      {hasRemarks && (
        <div className="space-y-1">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#5B7062]">
            <MessageSquare className="w-3.5 h-3.5 text-[#1B5E3A]" />
            <span>Doorstep Notes</span>
          </div>
          <p className="text-xs text-[#202B24] leading-relaxed whitespace-pre-wrap break-words bg-[#F6F8F6] rounded-xl p-2.5">
            {trimmedRemarks}
          </p>
        </div>
      )}
    </section>
  );
};
