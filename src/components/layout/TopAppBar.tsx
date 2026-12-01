"use client";

import { Button } from '../ui';
import React, { useEffect, useState } from 'react';
import { MapPin, ChevronDown, Bell } from 'lucide-react';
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
        aria-label={`Choose location: ${primary}, ${secondary}`}
        aria-expanded={isSheetOpen}
        aria-haspopup="dialog"
        onClick={openSheet}
        className="flex min-h-11 min-w-0 flex-1 items-center justify-start gap-2 bg-transparent p-0 text-left hover:bg-transparent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B5E3A]"
      >
        <MapPin aria-hidden="true" className="h-[22px] w-[22px] shrink-0 text-[#FFC615]" strokeWidth={2.3} />
        <span className="flex min-w-0 flex-col">
          <span className="truncate text-[15px] font-bold leading-5 text-[#1B5E3A]" style={{ fontFamily: 'var(--font-heading)' }}>
            {primary}
          </span>
          <span className="flex min-w-0 items-center gap-1 text-[11px] font-normal leading-4 text-[#4E5651]">
            <span className="truncate">{secondary}</span>
            <ChevronDown aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-[#1B5E3A]" />
          </span>
        </span>
      </Button>

      <span className="grid h-11 w-11 shrink-0 place-items-center text-[#1B5E3A]" aria-hidden="true">
        <Bell className="h-[22px] w-[22px]" strokeWidth={1.8} />
      </span>
    </header>
  );
};
