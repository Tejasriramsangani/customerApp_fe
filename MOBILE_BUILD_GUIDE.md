# ASLI KAATA Customer App — Mobile Build Guide

## Backend Configuration
- **Production API Base URL:** `https://api.aslikaata.in/api/v1`
- **Production Socket.IO origin:** `https://api.aslikaata.in` (Socket.IO negotiates secure WebSocket over HTTPS)
- **Local development API:** `http://localhost:4000/api/v1`
- **Local development Socket.IO origin:** `http://localhost:4000`
- **Platform:** Next.js 16 → Capacitor 8 → Android APK

---

## Prerequisites

Install the following before proceeding:

| Tool | Version | Install |
|------|---------|---------|
| Node.js | ≥ 18 | https://nodejs.org |
| Android Studio | Ladybug+ | https://developer.android.com/studio |
| Java JDK | 17 | bundled with Android Studio |
| Android SDK | 34 | via Android Studio SDK Manager |

---

## Step-by-Step Mobile Build

### 1. Install dependencies
```bash
cd customerApp_fe
npm install
```

### 2. Add Android platform (run once)
```bash
npx cap add android
node android-config/post-android-setup.js    # patches HTTP + network security
```

### 3. Build the static export and sync to Android
```bash
npm run build:app
# Runs: CAPACITOR_BUILD=1 next build --webpack && cap sync android
```

### 4. Open in Android Studio
```bash
npm run android:open
# Then: Build → Make Project → Run → Select Device
```

---

## Environment Variables

Local Android debug builds use ADB reverse; production builds always use the HTTPS domain:
```
adb reverse tcp:4000 tcp:4000
npm run build:app:local
```
For a production Android release bundle, run `npm run build:app`; it pins the HTTPS API and Socket.IO URLs and rejects insecure or mismatched endpoints.

---

## Changes Made for Mobile

| File | What Changed |
|------|-------------|
| `.env.local` | ✅ Created — sets backend IP for all API calls |
| `capacitor.config.ts` | ✅ Added `allowNavigation`, `allowMixedContent`, edge-to-edge |
| `next.config.ts` | ✅ Added `trailingSlash: true` for Capacitor static export |
| `src/app/globals.css` | ✅ Input font-size ≥ 16px (no iOS zoom), safe areas, overscroll |
| `src/app/layout.tsx` | ✅ `viewportFit: "cover"`, `display: swap` for font, Apple PWA meta |
| `public/manifest.json` | ✅ Created PWA manifest |
| `android-config/` | ✅ Network security config + setup script |

---

## App Flow (All Screens)

```
Splash ──► Onboarding (5 slides) ──► Location Gate ──► Login ──► OTP ──► Personalize
                                                                              │
                                                                              ▼
                                                                       Main App Shell
                                                                       ├── Home Tab
                                                                       ├── Rates Tab
                                                                       ├── + Request (Booking Wizard)
                                                                       ├── My Pickups Tab
                                                                       └── Profile Tab
```

---

## Key Architecture Notes

- **API client** (`src/lib/api-client.ts`): automatic JWT Bearer injection, 401 → refresh token rotation, server health monitoring
- **Push notifications**: Capacitor `@capacitor/push-notifications`, FCM via backend `/devices` endpoint
- **Real-time tracking**: Socket.IO client connects on `PickupDetailsScreen` to live pickup room
- **GPS location**: Browser Geolocation API + backend reverse geocode at `/geo/reverse`
- **Photo upload**: Cloudinary signed upload via backend `/uploads/sign`
- **Offline resilience**: `localStorage` for auth tokens, profile, location — session survives app restart

---

## Troubleshooting

| Problem | Fix |
|---------|-----|
| Local debug API calls fail on device | Run `adb reverse tcp:4000 tcp:4000`, then rebuild with `npm run build:app:local` |
| Production API calls fail | Confirm the release build uses `https://api.aslikaata.in/api/v1` and the backend CORS allowlist includes the app origin |
| Socket.IO disconnects | Confirm the configured origin is `https://api.aslikaata.in` in production or `http://localhost:4000` for local debug |
| White screen on launch | Check `out/` directory was created by `next build`; ensure `webDir: "out"` in `capacitor.config.ts` |
| Font not loading | Google Fonts need internet; `display: "swap"` falls back to system font during load |
| GPS not working | In Android Studio, ensure `ACCESS_FINE_LOCATION` permission in `AndroidManifest.xml` |
| Push notifications not working | Requires Firebase setup + `google-services.json` in `android/app/` |

