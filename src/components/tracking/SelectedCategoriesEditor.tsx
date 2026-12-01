"use client";

import React, { useMemo } from 'react';
import { resolveQuickScrapType } from '../../lib/scrap-types';

export interface ScrapTypeSnapshot {
  id?: string;
  code: string;
  name: string;
  imageUrl?: string | null;
  fallbackEmoji?: string;
}

interface SelectedCategoriesEditorProps {
  selectedScrapTypeSnapshots?: ScrapTypeSnapshot[];
  selectedScrapTypeNames?: string[];
  selectedCategoryIds?: string[];
  rawCategories?: Array<{ _id?: string; code?: string; name?: string; imageUrl?: string } | string>;
}

export const SelectedCategoriesEditor: React.FC<SelectedCategoriesEditorProps> = ({
  selectedScrapTypeSnapshots = [],
  selectedScrapTypeNames = [],
  selectedCategoryIds = [],
  rawCategories = [],
}) => {
  const resolved = useMemo(() => {
    if (selectedScrapTypeSnapshots.length > 0) {
      return selectedScrapTypeSnapshots.map((snap) => ({
        key: snap.code || snap.id || snap.name,
        label: snap.name || resolveQuickScrapType(snap.code).label === snap.code
          ? (snap.name || 'Saved selection (label unavailable)')
          : resolveQuickScrapType(snap.code).label,
        imageUrl: snap.imageUrl ?? null,
        icon: snap.fallbackEmoji || '♻️',
      }));
    }
    if (selectedScrapTypeNames.length > 0) {
      return selectedScrapTypeNames.map((label, index) => ({
        key: `saved-scrap-name-${index}-${label}`,
        label,
        imageUrl: null,
        icon: '♻️',
      }));
    }

    const source = rawCategories.length > 0 ? rawCategories : selectedCategoryIds;
    const seen = new Set<string>();
    const items: Array<{ key: string; label: string; imageUrl?: string | null; icon: string }> = [];

    for (const entry of source) {
      const id =
        typeof entry === 'string'
          ? entry
          : String(entry?._id || entry?.code || entry?.name || '');
      if (!id || seen.has(id)) continue;
      seen.add(id);

      const quick = resolveQuickScrapType(
        typeof entry === 'object' && entry?.name ? entry.name : id,
      );
      const isUnresolvedCodeOrId = typeof entry === 'string' && quick.label === id;
      items.push({
        key: id,
        label: isUnresolvedCodeOrId ? 'Saved selection (label unavailable)' : quick.label,
        imageUrl: typeof entry === 'object' && entry?.imageUrl ? entry.imageUrl : null,
        icon: quick.icon,
      });
    }
    return items;
  }, [selectedScrapTypeSnapshots, selectedScrapTypeNames, rawCategories, selectedCategoryIds]);

  if (resolved.length === 0) return null;

  return (
    <section
      aria-label="Selected Scrap Types"
      className="w-full rounded-2xl border border-[#E4E8E5] bg-[#FEFEFE] p-4 space-y-2.5"
    >
      <h2 className="text-sm font-bold text-[#202B24] tracking-tight">Selected Scrap Types</h2>
      <div className="flex flex-wrap gap-2">
        {resolved.map((item) => (
          <span
            key={item.key}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border border-[#1B5E3A]/20 bg-[#E8F3EC] text-[13px] font-semibold text-[#1B5E3A]"
          >
            {item.imageUrl ? (
              <img src={item.imageUrl} alt="" className="w-5 h-5 object-contain shrink-0" />
            ) : (
              <span className="text-base leading-none shrink-0" aria-hidden="true">
                {item.icon}
              </span>
            )}
            <span className="whitespace-nowrap">{item.label}</span>
          </span>
        ))}
      </div>
    </section>
  );
};
