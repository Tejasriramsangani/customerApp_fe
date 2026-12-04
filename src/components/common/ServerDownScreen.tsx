"use client";

import { Button } from '../ui';
import React, { useState, useEffect, useRef } from 'react';
import { ServerOff, RefreshCw, WifiOff, PhoneCall, AlertTriangle } from 'lucide-react';
import { BrandLogo } from './BrandLogo';

interface ServerDownScreenProps {
  onRetry: () => void | Promise<void>;
  isRetrying?: boolean;
  errorDetails?: string;
  autoRetrySeconds?: number;
}

export const ServerDownScreen: React.FC<ServerDownScreenProps> = ({
  onRetry,
  isRetrying = false,
  errorDetails = 'Unable to reach ASLI KAATA API server',
  autoRetrySeconds = 12,
}) => {
  const [countdown, setCountdown] = useState<number>(autoRetrySeconds);
  const [showDiagnostics, setShowDiagnostics] = useState<boolean>(false);
  const retryRef = useRef(onRetry);

  useEffect(() => { retryRef.current = onRetry; }, [onRetry]);

  // Auto-retry countdown
  useEffect(() => {
    if (isRetrying) return;
    let remaining = autoRetrySeconds;
    const timer = window.setInterval(() => {
      remaining -= 1;
      if (remaining <= 0) {
        remaining = autoRetrySeconds;
        setCountdown(autoRetrySeconds);
        void Promise.resolve(retryRef.current()).catch(() => undefined);
      } else {
        setCountdown(remaining);
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [isRetrying, autoRetrySeconds]);

  return (
    <div className="fixed inset-0 z-[9999] bg-gradient-to-b from-brand via-[var(--brand-dark)] to-[var(--brand-dark)] text-white flex flex-col justify-between p-6 overflow-y-auto">
      {/* Background Ambient Glow Circles */}
      <div className="absolute top-1/4 -left-20 w-72 h-72 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-1/4 -right-20 w-80 h-80 bg-teal-500/10 rounded-full blur-3xl pointer-events-none" />

      {/* Top Header Bar */}
      <div className="relative z-10 flex items-center justify-between pt-2">
        <BrandLogo variant="light" size="sm" />
        <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-red-500/15 border border-red-500/30 text-red-300 text-xs font-semibold">
          <span className="w-2 h-2 rounded-full bg-red-400 animate-ping" />
          <span>Server Offline</span>
        </div>
      </div>

      {/* Center Animated Hero */}
      <div className="customer-offline-content relative z-10 flex-1 min-h-0 flex flex-col items-center justify-center text-center my-6 max-w-sm mx-auto">
        {/* Animated Radar & Server Illustration */}
        <div className="relative w-36 h-36 mb-6 flex items-center justify-center">
          {/* Sonar Ripple Rings */}
          <div className="absolute inset-0 rounded-full border-2 border-emerald-500/20 animate-ping duration-1000" />
          <div className="absolute inset-3 rounded-full border border-teal-400/30 animate-pulse" />
          <div className="absolute inset-6 rounded-full bg-emerald-950/60  border border-emerald-500/30 shadow-2xl" />

          {/* Central Disconnected Icon */}
          <div className="relative z-10 flex flex-col items-center justify-center">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-emerald-600 to-teal-400 flex items-center justify-center shadow-lg ">
              <ServerOff className="w-8 h-8 text-slate-950 stroke-[2.2]" />
            </div>
          </div>

          {/* Floating Offline Badge */}
          <div className="absolute -bottom-1 -right-1 w-9 h-9 rounded-full bg-red-500 border-2 border-brand flex items-center justify-center text-white shadow-md animate-bounce">
            <WifiOff className="w-4 h-4" />
          </div>
        </div>

        {/* Status Typography */}
        <h2 className="text-2xl font-bold tracking-tight text-white mb-2">
          Server Under Maintenance
        </h2>
        <p className="text-sm text-emerald-100/80 leading-relaxed max-w-xs mb-4">
          Our backend engine is temporarily warming up or undergoing quick scheduled optimization.
          Your data is completely safe.
        </p>

        {/* Auto Reconnect Status Pill */}
        <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-slate-900/60 border border-emerald-500/25 text-emerald-300 text-xs font-medium ">
          <RefreshCw className={`w-3.5 h-3.5 ${isRetrying ? 'animate-spin text-emerald-400' : ''}`} />
          <span>
            {isRetrying
              ? 'Attempting to reconnect now...'
              : `Auto-reconnecting in ${countdown}s`}
          </span>
        </div>
      </div>

      {/* Bottom Actions & Support Footer */}
      <div className="relative z-10 shrink-0 space-y-3 max-w-sm mx-auto w-full pb-2">
        {/* Primary Manual Retry CTA */}
        <Button aria-label="Refresh"
          onClick={() => onRetry()}
          disabled={isRetrying}
          className="w-full py-4 px-6 rounded-2xl bg-gradient-to-r from-emerald-500 via-emerald-400 to-teal-400 hover:brightness-105 active:scale-[0.98] text-slate-950 font-bold text-sm tracking-wide shadow-xl  transition-all flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-60"
        >
          <RefreshCw className={`w-4 h-4 stroke-[2.5] ${isRetrying ? 'animate-spin' : ''}`} />
          <span>{isRetrying ? 'Checking Server Status...' : 'Try Connecting Now'}</span>
        </Button>

        {/* Technical Diagnostics Collapsible */}
        <div className="text-center pt-1">
          <Button
            onClick={() => setShowDiagnostics((prev) => !prev)}
            className="text-[11px] text-emerald-300/60 hover:text-emerald-300 underline transition cursor-pointer"
          >
            {showDiagnostics ? 'Hide Technical Details' : 'View Diagnostics'}
          </Button>

          {showDiagnostics && (
            <div className="mt-2 p-3 rounded-xl bg-slate-950/80 border border-slate-800 text-[11px] text-slate-400 text-left font-mono space-y-1">
              <div className="flex items-center gap-1.5 text-amber-400">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span className="font-bold">Diagnostics Info</span>
              </div>
              <p className="truncate">Status: Connection Failed (Cold Start or Down)</p>
              <p className="truncate">Target: {errorDetails}</p>
              <p className="text-[11px] text-slate-500">Timestamp: {new Date().toLocaleTimeString()}</p>
            </div>
          )}
        </div>

        {/* Operations Helpline */}
        <div className="pt-2 border-t border-emerald-900/40 flex items-center justify-center gap-4 text-xs text-emerald-200/70">
          <a
            href="tel:919908123456"
            className="inline-flex items-center gap-1.5 hover:text-white transition"
          >
            <PhoneCall className="w-3.5 h-3.5 text-emerald-400" />
            <span>Need Scrap Pickup Urgently? Call Desk</span>
          </a>
        </div>
      </div>
    </div>
  );
};
