"use client";

import { useEffect, useState } from "react";

type VersionPolicy = {
  appKey: string;
  latestVersion: string;
  minimumSupportedVersion: string;
  latestVersionCode: number;
  minimumVersionCode: number;
  forceUpdate: boolean;
  updateMessage: string;
  playStoreUrl: string;
  packageId: string;
};

type CapacitorWindow = Window & {
  Capacitor?: {
    isNativePlatform?: () => boolean;
    Plugins?: {
      App?: {
        getInfo?: () => Promise<{ version?: string; build?: string }>;
        addListener?: (
          eventName: string,
          cb: (state: { isActive: boolean }) => void,
        ) => Promise<{ remove: () => void }>;
      };
    };
  };
};

export function AppVersionGuard() {
  const [policy, setPolicy] = useState<VersionPolicy | null>(null);
  const [mode, setMode] = useState<"none" | "optional" | "mandatory">("none");

  useEffect(() => {
    const win = window as CapacitorWindow;
    if (!win.Capacitor?.isNativePlatform?.()) return;

    let lastChecked = 0;
    const checkVersion = async () => {
      const now = Date.now();
      if (now - lastChecked < 60_000) return;
      lastChecked = now;

      try {
        const info = await win.Capacitor?.Plugins?.App?.getInfo?.();
        const installedCode = Number(info?.build || 0);
        if (!installedCode) return;

        const apiBase = (process.env.NEXT_PUBLIC_API_URL || "https://api.aslikaata.in/api/v1").replace(/\/+$/, "");
        const res = await fetch(`${apiBase}/app-version/customer`);
        if (!res.ok) return;
        const json = (await res.json()) as { data?: VersionPolicy } | VersionPolicy;
        const data = "data" in json && json.data ? json.data : (json as VersionPolicy);
        if (!data?.packageId) return;

        setPolicy(data);
        if (data.forceUpdate || installedCode < Number(data.minimumVersionCode || 0)) {
          setMode("mandatory");
        } else if (installedCode < Number(data.latestVersionCode || 0)) {
          setMode("optional");
        } else {
          setMode("none");
        }
      } catch {
        // Ignore transient network errors during version check
      }
    };

    void checkVersion();
    let active = true;
    let listenerHandle: { remove: () => void } | undefined;
    void win.Capacitor?.Plugins?.App?.addListener?.("appStateChange", (state) => {
      if (state.isActive) void checkVersion();
    }).then((handle) => {
      if (!active) void handle.remove();
      else listenerHandle = handle;
    }).catch(() => undefined);

    return () => {
      active = false;
      if (listenerHandle) void listenerHandle.remove();
    };
  }, []);

  if (mode === "none" || !policy) return null;

  const openStore = () => {
    const marketUrl = `market://details?id=${policy.packageId}`;
    window.location.href = marketUrl;
    setTimeout(() => {
      window.open(policy.playStoreUrl, "_blank", "noopener,noreferrer");
    }, 600);
  };

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs">
      <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl">
        <h2 className="text-lg font-bold text-slate-900">
          {mode === "mandatory" ? "Update Required" : "Update Available"}
        </h2>
        <p className="mt-2 text-sm text-slate-600">
          {policy.updateMessage || `A new version (${policy.latestVersion}) of Asli Kaata is available on Google Play.`}
        </p>
        <div className="mt-5 flex justify-end gap-2">
          {mode === "optional" && (
            <button
              type="button"
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700"
              onClick={() => setMode("none")}
            >
              Later
            </button>
          )}
          <button
            type="button"
            className="rounded-xl bg-[#1B5E3A] px-4 py-2 text-sm font-bold text-white"
            onClick={openStore}
          >
            Update Now
          </button>
        </div>
      </div>
    </div>
  );
}
