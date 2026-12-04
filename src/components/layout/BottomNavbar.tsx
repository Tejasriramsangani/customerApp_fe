"use client";

import React from 'react';
import { House, IndianRupee, PackageCheck, Plus, UserRound } from 'lucide-react';
import styles from './BottomNavbar.module.css';

export type NavTab = 'home' | 'rates' | 'request' | 'pickups' | 'profile';

interface BottomNavbarProps {
  activeTab: NavTab;
  onTabChange: (tab: NavTab) => void;
  pendingCount?: number;
}

const destinations: { tab: NavTab; label: string; Icon: typeof House }[] = [
  { tab: 'home', label: 'Home', Icon: House },
  { tab: 'rates', label: 'Scrap Rates', Icon: IndianRupee },
  { tab: 'request', label: 'Schedule', Icon: Plus },
  { tab: 'pickups', label: 'My Pickups', Icon: PackageCheck },
  { tab: 'profile', label: 'Profile', Icon: UserRound },
];

export const BottomNavbar: React.FC<BottomNavbarProps> = ({ activeTab, onTabChange, pendingCount = 0 }) => (
  <nav aria-label="Main navigation" className={`customer-bottom-nav ${styles.nav}`}>
    <div className={styles.container}>
      {destinations.map(({ tab, label, Icon }) => (
        <button
          key={tab}
          type="button"
          aria-current={activeTab === tab ? 'page' : undefined}
          onClick={() => onTabChange(tab)}
          className={`${styles.item} ${activeTab === tab ? styles.active : ''}`}
          aria-label={tab === 'request' ? 'Schedule a pickup' : label}
        >
          <span className={styles.iconWrap}>
            <Icon aria-hidden="true" className={styles.icon} strokeWidth={activeTab === tab ? 2.4 : 1.8} />
            {tab === 'pickups' && pendingCount > 0 && <span className={styles.badge}>{pendingCount}</span>}
          </span>
          <span className={styles.label}>{label}</span>
        </button>
      ))}
    </div>
  </nav>
);
