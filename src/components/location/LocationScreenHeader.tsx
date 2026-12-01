"use client";

import { ArrowLeft } from "lucide-react";
import styles from "./LocationScreenHeader.module.css";

/** Parents own safe-area padding so nested screens do not double the inset. */
export function LocationScreenHeader({ title, onBack, backLabel = "Back", safeArea = false }: {
  title: string;
  onBack: () => void;
  backLabel?: string;
  safeArea?: boolean;
}) {
  return <header className={`${styles.header} ${safeArea ? styles.safeArea : ""}`}>
    <button type="button" onClick={onBack} aria-label={backLabel} className={styles.back}><ArrowLeft aria-hidden="true" /></button>
    <h2>{title}</h2>
  </header>;
}
