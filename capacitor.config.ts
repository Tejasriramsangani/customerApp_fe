import type { CapacitorConfig } from '@capacitor/cli';

const liveReloadEnabled = process.env.CAPACITOR_LIVE_RELOAD === 'true' && process.env.CAPACITOR_BUILD_TARGET === 'local';
const liveReloadUrl = process.env.CAPACITOR_SERVER_URL?.trim();
if (liveReloadEnabled && liveReloadUrl !== 'http://localhost:3000') {
  throw new Error('Customer Capacitor live reload must use the loopback Next.js server on port 3000.');
}

const config: CapacitorConfig = {
  appId: 'com.aslikaata.customer',
  appName: 'Asli Kaata',
  webDir: 'out',
  server: {
    androidScheme: 'https',
    ...(liveReloadEnabled ? { url: liveReloadUrl, cleartext: true } : {}),
  },
  android: {
    allowMixedContent: false,
    backgroundColor: '#FEFEFE',
  },
  plugins: {
    // Reserve system bars/cutouts and resize for the IME in native code.
    // Match viewport-fit=contain to prevent first-frame layout changes.
    SystemBars: {
      insetsHandling: 'native',
      initialViewportFitValueHint: 'contain',
      style: 'LIGHT',
      hidden: false,
    },
    PushNotifications: {
      presentationOptions: ['badge', 'sound', 'alert'],
    },
    SplashScreen: {
      launchShowDuration: 1500,
      backgroundColor: '#1B5E3A',
      showSpinner: false,
      androidSpinnerStyle: 'small',
    },
  },
};

export default config;
