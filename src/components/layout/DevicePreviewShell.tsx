"use client";

import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { Capacitor } from "@capacitor/core";
import styles from "./DevicePreviewShell.module.css";

const MOBILE_WIDTH = 390;
const MOBILE_HEIGHT = 844;

export function DevicePreviewShell({ children }: { children: React.ReactNode }) {
  const [scale, setScale] = useState(1);
  const stageRef = useRef<HTMLDivElement>(null);
  const previewRef = useRef<HTMLDivElement>(null);

  const measure = useCallback(() => {
    const stage = stageRef.current;
    if (!stage || Capacitor.isNativePlatform() || !window.matchMedia("(min-width: 900px)").matches) {
      setScale(1);
      return;
    }

    const bounds = stage.getBoundingClientRect();
    const workspaceInset = 24;
    const nextScale = Math.min(
      (bounds.width - workspaceInset * 2) / MOBILE_WIDTH,
      (bounds.height - workspaceInset * 2) / MOBILE_HEIGHT,
      1,
    );
    setScale(Math.max(0.1, nextScale));
  }, []);

  useLayoutEffect(() => {
    if (previewRef.current) previewRef.current.dataset.native = String(Capacitor.isNativePlatform());
    measure();
    const stage = stageRef.current;
    if (!stage) return;
    const observer = new ResizeObserver(measure);
    observer.observe(stage);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [measure]);

  return (
    <div ref={previewRef} className={styles.preview}>
      <div ref={stageRef} className={styles.stage}>
        <div
          className={`customer-safe-frame ${styles.device}`}
          data-preview-device="mobile"
          style={{
            "--preview-device-width": `${MOBILE_WIDTH}px`,
            "--preview-device-height": `${MOBILE_HEIGHT}px`,
            "--preview-device-scale": scale,
          } as React.CSSProperties}
        >
          <div id="customer-mobile-shell" className="customer-mobile-shell">
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
