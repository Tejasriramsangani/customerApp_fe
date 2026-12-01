#!/usr/bin/env node
/**
 * post-android-setup.js
 *
 * Run this after `cap add android` to patch the Android project for:
 *  1. HTTPS-only production networking (debug builds allow loopback for ADB reverse)
 *  2. Disabling auto-backup to prevent token leaks
 *  3. Necessary permissions for GPS and notifications
 *
 * Usage:  node android-config/post-android-setup.js
 */
const fs   = require('fs');
const path = require('path');

const ANDROID_DIR = path.join(__dirname, '..', 'android');
const MANIFEST    = path.join(ANDROID_DIR, 'app', 'src', 'main', 'AndroidManifest.xml');
const XML_RES_DIR = path.join(ANDROID_DIR, 'app', 'src', 'main', 'res', 'xml');
const NET_CFG     = path.join(XML_RES_DIR, 'network_security_config.xml');
const NET_CFG_SRC = path.join(__dirname, 'network_security_config.xml');
const DEBUG_XML_RES_DIR = path.join(ANDROID_DIR, 'app', 'src', 'debug', 'res', 'xml');
const DEBUG_NET_CFG = path.join(DEBUG_XML_RES_DIR, 'network_security_config.xml');
const DEBUG_NET_CFG_SRC = path.join(__dirname, 'network_security_config.debug.xml');

// ─── 1. Copy network security config ───────────────────────────────────────
if (!fs.existsSync(XML_RES_DIR)) fs.mkdirSync(XML_RES_DIR, { recursive: true });
fs.copyFileSync(NET_CFG_SRC, NET_CFG);
console.log('✅  Copied network_security_config.xml');
if (!fs.existsSync(DEBUG_XML_RES_DIR)) fs.mkdirSync(DEBUG_XML_RES_DIR, { recursive: true });
fs.copyFileSync(DEBUG_NET_CFG_SRC, DEBUG_NET_CFG);
console.log('✅  Copied debug-only loopback network security config');

// ─── 2. Patch AndroidManifest.xml ──────────────────────────────────────────
if (!fs.existsSync(MANIFEST)) {
  console.error('❌  AndroidManifest.xml not found. Run `cap add android` first.');
  process.exit(1);
}

let manifest = fs.readFileSync(MANIFEST, 'utf-8');

// Ensure allowBackup="false"
manifest = manifest.replace(/android:allowBackup="true"/g, 'android:allowBackup="false"');

// Production manifests stay HTTPS-only. Debug ADB reverse access is constrained
// to localhost by the debug source-set network security config.
if (/android:usesCleartextTraffic="[^"]*"/.test(manifest)) {
  manifest = manifest.replace(/android:usesCleartextTraffic="[^"]*"/, 'android:usesCleartextTraffic="false"');
} else {
  manifest = manifest.replace(/(<application\b[^>]*?)>/, '$1\n        android:usesCleartextTraffic="false">');
}
if (!manifest.includes('networkSecurityConfig')) {
  manifest = manifest.replace(/(<application\b[^>]*?)>/, '$1\n        android:networkSecurityConfig="@xml/network_security_config">');
}

// Add required permissions if missing
const PERMS = [
  '<uses-permission android:name="android.permission.INTERNET" />',
  '<uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />',
  '<uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />',
  '<uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" />',
  '<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />',
];

for (const perm of PERMS) {
  if (!manifest.includes(perm)) {
    manifest = manifest.replace('</manifest>', `    ${perm}\n</manifest>`);
    console.log(`✅  Added permission: ${perm}`);
  }
}

fs.writeFileSync(MANIFEST, manifest, 'utf-8');
console.log('\n🎉  Android project verified and configured!\n');
