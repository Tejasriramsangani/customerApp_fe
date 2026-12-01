"use client";

import React from 'react';
import { ChartNoAxesColumnIncreasing, House, PackageCheck, Plus, UserRound } from 'lucide-react';
import { motion } from 'framer-motion';
import styles from './BottomNavbar.module.css';

export type NavTab = 'home' | 'rates' | 'request' | 'pickups' | 'profile';

interface BottomNavbarProps {
  activeTab: NavTab;
  onTabChange: (tab: NavTab) => void;
  pendingCount?: number;
}

const destinations: { tab: NavTab; label: string; Icon: typeof House }[] = [
  { tab: 'home', label: 'Home', Icon: House },
  { tab: 'rates', label: 'Scrap Rates', Icon: ChartNoAxesColumnIncreasing },
  { tab: 'pickups', label: 'My Pickups', Icon: PackageCheck },
  { tab: 'profile', label: 'Profile', Icon: UserRound },
];

export const BottomNavbar: React.FC<BottomNavbarProps> = ({ activeTab, onTabChange, pendingCount = 0 }) => (
  <nav aria-label="Main navigation" className={`customer-bottom-nav ${styles.nav}`}>
    <div className={styles.container}>
      {destinations.slice(0, 2).map(({ tab, label, Icon }) => (
        <button
          key={tab}
          type="button"
          aria-current={activeTab === tab ? 'page' : undefined}
          onClick={() => onTabChange(tab)}
          className={`${styles.item} ${activeTab === tab ? styles.active : ''}`}
        >
          <Icon aria-hidden="true" className={styles.icon} strokeWidth={activeTab === tab ? 2.4 : 1.8} />
          <span>{label}</span>
        </button>
      ))}

      <div className={styles.requestWrap}>
        <motion.button
          type="button"
          whileTap={{ scale: 0.94 }}
          aria-current={activeTab === 'request' ? 'page' : undefined}
          onClick={() => onTabChange('request')}
          className={styles.requestButton}
          aria-label="Request a pickup"
        >
          <Plus aria-hidden="true" className={styles.requestIcon} />
        </motion.button>
        <span className={styles.requestLabel}>Request</span>
      </div>

      {destinations.slice(2).map(({ tab, label, Icon }) => (
        <button
          key={tab}
          type="button"
          aria-current={activeTab === tab ? 'page' : undefined}
          onClick={() => onTabChange(tab)}
          className={`${styles.item} ${activeTab === tab ? styles.active : ''}`}
        >
          <span className={styles.iconWrap}>
            <Icon aria-hidden="true" className={styles.icon} strokeWidth={activeTab === tab ? 2.4 : 1.8} />
            {tab === 'pickups' && pendingCount > 0 && <span className={styles.badge}>{pendingCount}</span>}
          </span>
          <span>{label}</span>
        </button>
      ))}
    </div>
  </nav>
);
