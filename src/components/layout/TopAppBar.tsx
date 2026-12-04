"use client";

import { Button } from '../ui';
import React, { useEffect, useState } from 'react';
import { ChevronDown, Bell } from 'lucide-react';
import { useLocation } from '../../context/LocationContext';
import { navbarLocation } from '../../lib/navbar-location';

interface TopAppBarProps {
  overlay?: boolean;
}

export const TopAppBar: React.FC<TopAppBarProps> = ({
  overlay = false,
}) => {
  const { location, openSheet, isSheetOpen } = useLocation();
  const [isScrolled, setIsScrolled] = useState(false);
  const { primary, secondary } = navbarLocation(location);

  useEffect(() => {
    const scrollContainer = document.getElementById('main-content');
    if (!scrollContainer) return;
    const update = () => setIsScrolled(scrollContainer.scrollTop > 32);
    update();
    scrollContainer.addEventListener('scroll', update, { passive: true });
    return () => scrollContainer.removeEventListener('scroll', update);
  }, []);

  return (
    <header className={`sticky top-0 z-30 flex shrink-0 items-center justify-between gap-3 border-b px-4 py-2 transition-[background-color,border-color,box-shadow] duration-200 ${overlay ? '-mb-[61px]' : ''} ${isScrolled ? 'border-[#E4E8E3] bg-white/95 shadow-[0_2px_8px_rgba(17,17,17,0.05)]' : 'border-transparent bg-transparent shadow-none'}`}>
      <Button
        aria-label={`Choose location: ${primary}. Full address: ${location.formattedAddress || secondary}`}
        aria-expanded={isSheetOpen}
        aria-haspopup="dialog"
        onClick={openSheet}
        className="flex min-h-12 min-w-0 flex-1 items-center justify-start gap-2 bg-transparent p-0 text-left hover:bg-transparent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B5E3A]"
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" className="h-7 w-7 shrink-0">
          <path d="M12 22s8-7.2 8-13A8 8 0 0 0 4 9c0 5.8 8 13 8 13Z" fill="#1B5E3A" />
          <circle cx="12" cy="9" r="3" fill="#FEFEFE" />
        </svg>
        <span className="flex min-w-0 flex-col">
          <span className="flex min-w-0 items-center gap-1">
            <span className="truncate text-[19px] font-bold leading-6 text-[#1B5E3A]" style={{ fontFamily: 'var(--font-heading)' }}>
              {primary}
            </span>
            <ChevronDown aria-hidden="true" className="h-4 w-4 shrink-0 text-[#1B5E3A]" />
          </span>
          <span className="min-w-0 truncate text-[13px] font-medium leading-[18px] text-[#4E5651]">
            <span className="truncate">{secondary}</span>
          </span>
        </span>
      </Button>

      <span className="grid h-11 w-11 shrink-0 place-items-center text-[#1B5E3A]" aria-hidden="true">
        <Bell className="h-[22px] w-[22px]" strokeWidth={1.8} />
      </span>
    </header>
  );
};
