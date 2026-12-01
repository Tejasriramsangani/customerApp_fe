import type { NextConfig } from "next";

// `npm run build:app` sets CAPACITOR_BUILD to produce the static bundle (./out) that is packaged
// into the Android app. The normal web build/dev server is unchanged.
const isCapacitorBuild = process.env.CAPACITOR_BUILD === "1";
const isLocalWebRuntime = process.env.ASLIKAATA_LOCAL_WEB_RUNTIME === "1";
const localDistDir = process.env.ASLIKAATA_LOCAL_DIST_DIR?.trim() || ".next-local";
const capacitorApiUrl = process.env.NEXT_PUBLIC_API_URL?.trim() || "https://api.aslikaata.in/api/v1";

function assertProductionEndpoints() {
  const isLocalAndroidBuild = isCapacitorBuild && process.env.CAPACITOR_BUILD_TARGET === "local";
  if ((process.env.NODE_ENV !== "production" || isLocalWebRuntime) && !isCapacitorBuild) return;

  let parsedApiUrl: URL;
  try {
    parsedApiUrl = new URL(capacitorApiUrl);
  } catch {
    throw new Error("A build requires NEXT_PUBLIC_API_URL to be an absolute URL.");
  }

  if (isLocalAndroidBuild) {
    if (parsedApiUrl.protocol !== "http:" || !["localhost", "127.0.0.1"].includes(parsedApiUrl.hostname)) {
      throw new Error("Local Android builds must target the loopback API for ADB reverse development.");
    }
    return;
  }

  const apiUrl = parsedApiUrl;
  const socketUrl = new URL(process.env.NEXT_PUBLIC_SOCKET_URL || apiUrl.origin);
  if (apiUrl.origin !== "https://api.aslikaata.in" || apiUrl.pathname.replace(/\/+$/, "") !== "/api/v1") {
    throw new Error("Production Customer builds must use https://api.aslikaata.in/api/v1.");
  }
  if (socketUrl.origin !== "https://api.aslikaata.in" || socketUrl.pathname !== "/") {
    throw new Error("Production Customer builds must use https://api.aslikaata.in for Socket.IO.");
  }
}

assertProductionEndpoints();

const nextConfig: NextConfig = {
  allowedDevOrigins: ['127.0.0.1'],
  // Keep local artifacts separate from deployable production and UI-preview bundles.
  ...(process.env.ASLIKAATA_LOCAL_UI_PREVIEW_RUNTIME === '1'
    ? { distDir: '.next-ui-preview' }
    : isLocalWebRuntime
      ? { distDir: localDistDir }
      : process.env.NODE_ENV === 'development'
        ? { distDir: '.next-dev' }
        : {}),
  ...(isCapacitorBuild
    ? {
        output: "export" as const,
        images: { unoptimized: true },
        // Required for Capacitor static export — no server-side features
        trailingSlash: true,
      }
    : {}),
};

export default nextConfig;
