/* eslint-disable @typescript-eslint/no-require-imports -- Node test runner */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const feRoot = path.resolve(__dirname, '..');
const readFe = (rel) => fs.readFileSync(path.join(feRoot, rel), 'utf8');

test('MyPickupsScreen has dedicated centred header and no manual refresh button', () => {
  const src = readFe('src/components/pickups/MyPickupsScreen.tsx');
  const app = readFe('src/app/page.tsx');
  assert.match(src, /My Pickups/);
  assert.doesNotMatch(src, /RefreshCw|handleRefresh|aria-label="Refresh"/);
  assert.match(app, /visibilitychange/);
  assert.match(app, /addEventListener\('online'/);
  assert.doesNotMatch(src, /visibilitychange|setInterval|socket\.io-client/);
  assert.match(src, /Active/);
  assert.match(src, /Completed/);
  assert.match(src, /Cancelled/);
});

test('PickupDetailsScreen has dedicated header without manual refresh and enforces pre/post assignment hierarchy', () => {
  const src = readFe('src/components/tracking/PickupDetailsScreen.tsx');
  assert.doesNotMatch(src, /RefreshCw|aria-label="Refresh"|title="Refresh"/);
  assert.match(src, /Pickup details/);
  assert.match(src, /PaymentMethodSheet/);
  assert.match(src, /\/customer\/pickups\/\$\{currentPickupId\}\/payment-method/);
  // Pre-assignment order: LifecycleStepper -> StatusNotificationBanner -> SelectedCategoriesEditor
  const stepperIdx = src.indexOf('<LifecycleStepper');
  const bannerIdx = src.indexOf('<StatusNotificationBanner');
  const preCatIdx = src.indexOf('<SelectedCategoriesEditor');
  assert.ok(stepperIdx > 0 && bannerIdx > stepperIdx && preCatIdx > bannerIdx);
  // Post-assignment order: SelectedCategoriesEditor -> EmployeeContactCard -> PickupQrCard
  const empIdx = src.indexOf('<EmployeeContactCard');
  const qrIdx = src.indexOf('<PickupQrCard');
  assert.ok(empIdx > 0 && qrIdx > empIdx);
});

test('SelectedCategoriesEditor and AdditionalInfoSection are strictly read-only', () => {
  const catSrc = readFe('src/components/tracking/SelectedCategoriesEditor.tsx');
  assert.match(catSrc, /Selected Scrap Types/);
  assert.doesNotMatch(catSrc, /Add Category|Remove Category|onUpdateCategories/);

  const infoSrc = readFe('src/components/tracking/AdditionalInfoSection.tsx');
  assert.match(infoSrc, /Additional Information/);
  assert.doesNotMatch(infoSrc, /onSavePreparation|Add Tool|Remove/);
});

test('EmployeeContactCard hides vehicle info and uses circular 56px photo with courier fallback', () => {
  const empSrc = readFe('src/components/tracking/EmployeeContactCard.tsx');
  assert.match(empSrc, /Your pickup executive/);
  assert.match(empSrc, /smiling-courier-green-avatar\.webp/);
  assert.match(empSrc, /w-14 h-14/);
  assert.doesNotMatch(empSrc, /vehicleNumber|vehicleModel|vehicleType/);
});

test('PickupQrCard has no manual refresh and opens scannable QR bottom sheet', () => {
  const qrSrc = readFe('src/components/tracking/PickupQrCard.tsx');
  assert.match(qrSrc, /Pickup verification/);
  assert.match(qrSrc, /Show QR code/);
  assert.doesNotMatch(qrSrc, /RefreshCw|Refresh QR/);
});

test('CustomerScrapPhotosSection uses Scrap Images heading', () => {
  const photoSrc = readFe('src/components/booking/CustomerScrapPhotosSection.tsx');
  assert.match(photoSrc, /Scrap Images/);
});
