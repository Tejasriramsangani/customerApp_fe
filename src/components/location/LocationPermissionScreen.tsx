"use client";

import React, { useState } from 'react';
import { motion } from 'framer-motion';
import Image from 'next/image';
import { Button } from '../ui';
import styles from './LocationPermissionScreen.module.css';
import { LocationData } from '../../context/LocationContext';
import { LocationBottomSheetModal } from './LocationBottomSheetModal';
import { useAuth } from '../../context/AuthContext';

interface LocationPermissionScreenProps {
  onLocationConfirmed: (location: LocationData) => void;
}

export const LocationPermissionScreen: React.FC<LocationPermissionScreenProps> = ({
  onLocationConfirmed,
}) => {
  const { isAuthenticated } = useAuth();
  const [isManualSheetOpen, setIsManualSheetOpen] = useState(false);
  const [requestCurrentLocationOnOpen, setRequestCurrentLocationOnOpen] = useState(false);
  const [sheetHint, setSheetHint] = useState('');

  const handleAllowLocation = () => {
    setSheetHint('');
    setRequestCurrentLocationOnOpen(true);
    setIsManualSheetOpen(true);
  };

  const handleManualSelection = (selectedLoc: LocationData) => {
    setIsManualSheetOpen(false);
    onLocationConfirmed(selectedLoc);
  };

  return (
    <section className={styles.screen} aria-labelledby="location-access-heading">
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.25 }} className={styles.illustration}>
        <Image
          src="/onboarding/location-pickup.webp"
          alt="A yellow and green scrap collection auto beneath a location pin in a leafy residential neighborhood."
          fill
          sizes="(max-width: 430px) 100vw, 430px"
          priority
          className={styles.artwork}
        />
        <div className={styles.introduction}>
          <h1 id="location-access-heading">Set your location<br />to get started</h1>
          <p>Allow your location or enter it manually to find the best pickup service available near you.</p>
        </div>
      </motion.div>

      <footer className={styles.actions}>
        <Button type="button" onClick={handleAllowLocation} className={styles.allow}>
          <span>Allow Current Location</span>
        </Button>
        <Button type="button" onClick={() => { setSheetHint(''); setRequestCurrentLocationOnOpen(false); setIsManualSheetOpen(true); }} className={styles.manual}>
          <span>Enter Location Manually</span>
        </Button>
      </footer>

      <LocationBottomSheetModal
        isOpen={isManualSheetOpen}
        onClose={() => { setIsManualSheetOpen(false); setRequestCurrentLocationOnOpen(false); }}
        onSelectLocation={handleManualSelection}
        initialHint={sheetHint}
        mode={isAuthenticated ? "account" : "preLogin"}
        requestCurrentLocationOnOpen={requestCurrentLocationOnOpen}
      />
    </section>
  );
};
