"use client";

import React, { useEffect, useId, useRef, useState } from 'react';
import Image from 'next/image';
import styles from './OurApproachSection.module.css';

const steps = [
  {
    title: 'Schedule Pickup',
    description: 'Book a doorstep pickup at your convenience.',
    image: 'schedule-pickup-v2', width: 1374, height: 1145,
    alt: 'Woman in a yellow-and-green saree booking on her phone beside a confirmed calendar.',
  },
  {
    title: 'Accurate Weighing',
    description: 'Get your scrap weighed accurately in front of you.',
    image: 'accurate-weighing-v2', width: 1374, height: 1145,
    alt: 'ASLI KAATA employee with a tablet beside paper, cardboard and a digital scale reading 12.40 kg.',
  },
  {
    title: 'Get the Best Value',
    description: 'Receive a fair and transparent price for your scrap.',
    image: 'get-best-value-v2', width: 1374, height: 1145,
    alt: 'Customer and collection executive reviewing scrap weights and a clear itemized valuation together.',
  },
  {
    title: 'Instant Payment',
    description: 'Get paid instantly through your preferred payment method.',
    image: 'instant-payment-v2', width: 1374, height: 1145,
    alt: 'Smiling woman in a yellow-and-green saree showing a payment-success checkmark on her phone.',
  },
  {
    title: 'Our Promise',
    description: 'Bringing back the trust you lost, and the value you deserve.',
    image: 'our-promise-v2', width: 1374, height: 1145,
    alt: 'ASLI KAATA collection team standing with a digital weighing scale and collection vehicle in Vijayawada.',
  },
];

export const OurApproachSection: React.FC = () => {
  const headingId = useId();
  const trackId = useId();
  const track = useRef<HTMLOListElement>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    const list = track.current;
    if (!list) return;
    const update = () => {
      const stride = list.children[1] instanceof HTMLElement
        ? list.children[1].offsetLeft - (list.children[0] as HTMLElement).offsetLeft : 1;
      const next = {
        index: Math.min(steps.length - 1, Math.round(list.scrollLeft / stride)),
      };
      setActiveIndex(previous => previous === next.index ? previous : next.index);
    };
    const frame = requestAnimationFrame(update);
    const observer = new ResizeObserver(update);
    observer.observe(list);
    list.addEventListener('scroll', update, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      list.removeEventListener('scroll', update);
    };
  }, []);

  const move = (direction: number) => {
    const list = track.current;
    if (!list) return;
    const target = list.children[Math.max(0, Math.min(steps.length - 1, activeIndex + direction))] as HTMLElement;
    const first = list.children[0] as HTMLElement;
    list.scrollTo({
      left: Math.min(target.offsetLeft - first.offsetLeft, list.scrollWidth - list.clientWidth),
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    });
  };

  return (
    <section className={styles.section} aria-labelledby={headingId}>
      <div className={styles.header}>
        <div className={styles.heading}>
          <h2 id={headingId}>How It Works</h2>
          <p>Sell your scrap in four simple steps.</p>
        </div>
        <svg className={styles.underline} viewBox="0 0 170 20" aria-hidden="true">
          <path d="M1 19C42-4 108-5 169 9C116 6 63 10 1 19Z" fill="#FFC615" />
        </svg>
      </div>
      <ol
        id={trackId}
        ref={track}
        className={styles.cards}
        aria-label="Scrap selling steps"
        tabIndex={0}
        onKeyDown={event => {
          if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
            event.preventDefault();
            move(event.key === 'ArrowLeft' ? -1 : 1);
          }
        }}
      >
        {steps.map((step, index) => (
          <li key={step.image} className={styles.card} aria-current={activeIndex === index ? 'step' : undefined}>
            <span className={styles.ribbon} aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
            <div className={styles.copy}>
              <h3>{step.title}</h3>
              <p>{step.description}</p>
            </div>
            <div className={styles.illustration}>
              <Image src={`/illustrations/selling-steps/${step.image}.webp`} alt={step.alt} width={step.width} height={step.height} sizes="(min-width: 960px) 25vw, (min-width: 620px) 50vw, 50vw" />
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
};
