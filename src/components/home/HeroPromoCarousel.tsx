"use client";

import React, { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { useReducedMotion } from 'framer-motion';
import styles from './HeroPromoCarousel.module.css';

interface HeroPromoCarouselProps {
  onBookPickup: () => void;
}

const banners = [
  {
    src: '/hero/your-time-your-pickup.webp',
    alt: 'Your Time. Your Pickup. Schedule a pickup at your convenience.',
    action: 'Schedule Pickup',
    cta: { left: 3.86, top: 63, width: 31.6, height: 7.9 },
  },
  {
    src: '/hero/clear-the-clutter-create-value.webp',
    alt: 'Clear the Clutter. Create Value. Turn everyday scrap into value.',
    action: 'Sell Your Scrap',
    cta: { left: 3.65, top: 59.8, width: 32.3, height: 8 },
  },
  {
    src: '/hero/friendly-scrap-collection-service.webp',
    alt: 'Friendly People. Reliable Service. Professional scrap collection at your doorstep.',
    action: 'Schedule Pickup',
    cta: { left: 3.65, top: 64, width: 32.3, height: 8.3 },
  },
  {
    src: '/hero/every-gram-counts-at-your-doorstep.webp',
    alt: 'Every Gram Counts. Accurate digital weighing at your doorstep.',
    action: 'Book a Pickup',
    cta: { left: 3.86, top: 64.37, width: 32, height: 8.34 },
  },
  {
    src: '/hero/better-tomorrow-recycling-pickup.webp',
    alt: 'Your Scrap. A Better Tomorrow. Give recyclable materials a second life.',
    action: 'Start Recycling',
    cta: { left: 3.43, top: 59, width: 30.4, height: 7.9 },
  },
  {
    src: '/hero/real-weight-real-value.webp',
    alt: 'Real Weight. Real Value. Accurate weights and fair prices.',
    action: 'Schedule Pickup',
    cta: { left: 4, top: 62.1, width: 31.4, height: 7.7 },
  },
  {
    src: '/hero/bulk-scrap-pickup-made-easy.webp',
    alt: 'Got Scrap in Bulk? We’ve Got You. Convenient collection for businesses.',
    action: 'Book Bulk Pickup',
    cta: { left: 3.5, top: 59.7, width: 31.5, height: 7.8 },
  },
];

export const HeroPromoCarousel: React.FC<HeroPromoCarouselProps> = ({ onBookPickup }) => {
  const [activeBanner, setActiveBanner] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const didSwipe = useRef(false);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    if (isPaused || reducedMotion) return;
    const timer = window.setInterval(() => {
      setActiveBanner((current) => (current + 1) % banners.length);
    }, 6000);
    return () => window.clearInterval(timer);
  }, [isPaused, reducedMotion]);

  const handleTouchStart = (event: React.TouchEvent<HTMLElement>) => {
    const touch = event.changedTouches[0];
    touchStart.current = touch ? { x: touch.clientX, y: touch.clientY } : null;
    didSwipe.current = false;
    setIsPaused(true);
  };

  const handleTouchEnd = (event: React.TouchEvent<HTMLElement>) => {
    const touch = event.changedTouches[0];
    if (touchStart.current && touch) {
      const dx = touch.clientX - touchStart.current.x;
      const dy = touch.clientY - touchStart.current.y;
      didSwipe.current = Math.hypot(dx, dy) > 8;
      if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy)) {
        const direction = dx > 0 ? -1 : 1;
        setActiveBanner((current) => (current + direction + banners.length) % banners.length);
      }
    }
    touchStart.current = null;
    setIsPaused(false);
  };

  return (
    <section
      className={styles.carousel}
      aria-label="ASLI KAATA pickup promotions"
      aria-roledescription="carousel"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocusCapture={() => setIsPaused(true)}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setIsPaused(false);
      }}
    >
      <div
        className={styles.banner}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={() => {
          touchStart.current = null;
          didSwipe.current = true;
          setIsPaused(false);
        }}
      >
        <div className={styles.track} style={{ transform: `translateX(-${activeBanner * 100}%)` }}>
          {banners.map((banner, index) => (
            <div
              key={banner.src}
              className={styles.slide}
              role="group"
              aria-roledescription="slide"
              aria-label={`${index + 1} of ${banners.length}`}
              aria-hidden={index !== activeBanner}
            >
              <div className={styles.artworkFrame}>
                <Image
                  src={banner.src}
                  alt={banner.alt}
                  fill
                  preload={index === 0}
                  sizes="(max-width: 480px) calc(100vw - 32px), 448px"
                  draggable={false}
                  className={styles.artwork}
                />
                <button
                  type="button"
                  className={styles.ctaHitArea}
                  tabIndex={index === activeBanner ? 0 : -1}
                  aria-label={banner.action}
                  style={{
                    left: `${banner.cta.left}%`,
                    top: `${banner.cta.top}%`,
                    width: `${banner.cta.width}%`,
                    height: `${banner.cta.height}%`,
                  }}
                  onClick={(event) => {
                    if (event.detail !== 0 && didSwipe.current) {
                      event.preventDefault();
                      didSwipe.current = false;
                      return;
                    }
                    onBookPickup();
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>
      {banners.length > 1 && (
        <div className={styles.pagination} role="group" aria-label="Choose promotion">
          {banners.map((banner, index) => (
            <button
              key={banner.src}
              type="button"
              className={styles.dotButton}
              aria-label={`Show promotion ${index + 1} of ${banners.length}`}
              aria-current={index === activeBanner ? 'true' : undefined}
              onClick={() => setActiveBanner(index)}
            >
              <span className={`${styles.dot} ${index === activeBanner ? styles.activeDot : ''}`} />
            </button>
          ))}
        </div>
      )}
    </section>
  );
};
