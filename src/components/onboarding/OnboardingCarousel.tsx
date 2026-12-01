"use client";

import React, { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { Button } from '../ui';
import { ArrowRight } from 'lucide-react';
import styles from './OnboardingCarousel.module.css';

interface OnboardingCarouselProps { onComplete: () => void; }

const SLIDES = [
  { title: 'Easy Scrap Pickup Booking', description: 'Schedule a doorstep scrap pickup at a time that works for you.', image: '/onboarding/onboarding-booking-20261120.webp', position: 'center 42%', alt: 'A customer booking a doorstep scrap pickup while a collection vehicle arrives.' },
  { title: 'Transparent Scrap Prices', description: 'Know your scrap rates upfront with clear and fair pricing.', image: '/onboarding/onboarding-scrap-prices-20261120.webp', position: 'center 44%', alt: 'A customer and collection partner review scrap materials and prices on a phone.' },
  { title: 'Accurate Digital Weighing', description: 'Get precise weights with transparent digital measurements.', image: '/onboarding/onboarding-digital-weighing-20261120.webp', position: 'center 45%', alt: 'A collection partner and customer review a digital scale reading for scrap.' },
  { title: 'Verified Pickup Professionals', description: 'Enjoy safe and reliable pickups from trusted professionals.', image: '/onboarding/onboarding-verified-professionals-20261120.webp', position: 'center 38%', alt: 'A uniformed collection professional with an ID badge and a verified recycling team.' },
  { title: 'Instant & Secure Payments', description: 'Receive your payment quickly and securely after pickup.', image: '/onboarding/onboarding-secure-payment-20261120.webp', position: 'center 45%', alt: 'A customer sees payment confirmation beside a collection professional.' },
] as const;

export const OnboardingCarousel: React.FC<OnboardingCarouselProps> = ({ onComplete }) => {
  const [currentSlide, setCurrentSlide] = useState(0);
  const [direction, setDirection] = useState<'forward' | 'back'>('forward');
  const [isTouching, setIsTouching] = useState(false);
  const [autoReset, setAutoReset] = useState(0);
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const didSwipe = useRef(false);
  const slide = SLIDES[currentSlide];
  const goTo = (index: number, manual = true) => {
    const normalized = (index + SLIDES.length) % SLIDES.length;
    setDirection(normalized < currentSlide && !(currentSlide === SLIDES.length - 1 && normalized === 0) ? 'back' : 'forward');
    setCurrentSlide(normalized);
    if (manual) setAutoReset(value => value + 1);
  };

  useEffect(() => {
    if (isTouching) return;
    const timer = window.setTimeout(() => {
      setDirection('forward');
      setCurrentSlide(index => (index + 1) % SLIDES.length);
    }, 4000);
    return () => window.clearTimeout(timer);
  }, [currentSlide, autoReset, isTouching]);

  return <section className={styles.onboarding} aria-label="Welcome to ASLI KAATA" aria-roledescription="carousel"
    onKeyDown={event => {
      if (event.key === 'ArrowRight') { event.preventDefault(); goTo(currentSlide + 1); }
      if (event.key === 'ArrowLeft') { event.preventDefault(); goTo(currentSlide - 1); }
    }}>
    <div className={styles.stage}
      onTouchStart={event => { setIsTouching(true); didSwipe.current = false; touchStart.current = { x: event.changedTouches[0].clientX, y: event.changedTouches[0].clientY }; }}
      onTouchCancel={() => { setIsTouching(false); touchStart.current = null; }}
      onTouchEnd={event => {
        setIsTouching(false);
        const start = touchStart.current; touchStart.current = null;
        if (!start) return;
        const dx = event.changedTouches[0].clientX - start.x, dy = event.changedTouches[0].clientY - start.y;
        if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) {
          didSwipe.current = true;
          goTo(currentSlide + (dx < 0 ? 1 : -1));
          window.setTimeout(() => { didSwipe.current = false; }, 0);
        }
      }}>
      <div className={styles.hero}>
          <div key={currentSlide} className={styles.artworkFrame} data-direction={direction}>
            <Image src={slide.image} alt={slide.alt} fill style={{ objectPosition: slide.position }}
              sizes="(max-width: 640px) 100vw, 640px" loading="eager" className={styles.featureImage} />
          </div>
      </div>
      <div className={styles.panel}>
        <div className={styles.content}>
            <div key={currentSlide} className={styles.copy} data-direction={direction}
              role="group" aria-roledescription="slide" aria-label={`${currentSlide + 1} of ${SLIDES.length}`}>
              <h1>{slide.title}</h1>
              <p>{slide.description}</p>
        <div className={styles.dots} aria-label="Choose an introduction slide">
          {SLIDES.map((item, index) => <Button key={item.title} type="button" className={styles.dotButton} aria-label={`Go to slide ${index + 1}: ${item.title.replaceAll('\n', ' ')}`} aria-current={currentSlide === index ? 'step' : undefined} onClick={() => goTo(index)}><span className={`${styles.dot} ${currentSlide === index ? styles.activeDot : ''}`} /></Button>)}
        </div>
            </div>
        </div>
        <footer className={styles.footer}>
      <Button type="button" onClick={() => { if (!didSwipe.current) onComplete(); }} className={styles.continueButton}><span>Get Started</span><ArrowRight size={19} aria-hidden="true"/></Button>
      <span className="sr-only" role="status" aria-live="polite">Slide {currentSlide + 1} of {SLIDES.length}: {slide.title.replaceAll('\n', ' ')}</span>
        </footer>
      </div>
    </div>
  </section>;
};
