const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('SE-3 Customer App optional photo upload integration preserves non-blocking booking', () => {
  const successStep = read('src/components/booking/BookingSuccessStep.tsx');
  assert.match(successStep, /CustomerScrapPhotosSection/);
  assert.match(successStep, /variant="booking-success"/);
  assert.match(successStep, /Go to Pickups/);
  assert.match(successStep, /onGoToPickups\(saved\)/);

  const detailsScreen = read('src/components/tracking/PickupDetailsScreen.tsx');
  assert.match(detailsScreen, /CustomerScrapPhotosSection/);
});

test('SE-3 CustomerScrapPhotosSection implements required customer-friendly copy, bottom sheet, preview, confirmation & lifecycle isolation', () => {
  const section = read('src/components/booking/CustomerScrapPhotosSection.tsx');
  assert.match(section, /Add Scrap Images/);
  assert.match(section, /Optional/);
  assert.match(section, /Share photos of your scrap to help our team identify materials and prepare for your pickup\./);
  assert.match(section, /Add Photos/);
  assert.match(section, /Take Photo/);
  assert.match(section, /Choose from Gallery/);
  assert.match(section, /Remove this photo\?/);
  assert.match(section, /You can add another photo before your pickup is processed\./);
  assert.match(section, /Remove Photo/);
  assert.match(section, /Preparing photo…/);
  assert.match(section, /Uploading…/);
  assert.match(section, /Adding photo…/);
  assert.match(section, /Photo added\./);
  assert.match(section, /Upload failed/);
  assert.match(section, /Retry/);
  assert.match(section, /MAX_CONCURRENT_UPLOADS = 2/);
  assert.match(section, /canManagePhotos/);
  assert.match(section, /startedKeysRef/);
  assert.doesNotMatch(section, /localStorage\.setItem/);
});

test('SE-3 photo-upload library enforces Capacitor Camera/Gallery, EXIF-strip optimization, progress & private authenticated upload', () => {
  const lib = read('src/lib/photo-upload.ts');
  assert.match(lib, /@capacitor\/camera/);
  assert.match(lib, /imageOrientation:\s*'from-image'/);
  assert.match(lib, /MAX_EDGE_PX = 1600/);
  assert.match(lib, /JPEG_QUALITY = 0\.82/);
  assert.match(lib, /image\/svg\+xml/);
  assert.match(lib, /Allow camera access to take photos of your scrap\./);
  assert.match(lib, /xhr\.upload\.onprogress/);
  assert.match(lib, /\/customer\/pickups\/\$\{encodeURIComponent\(pickupId\)\}\/photos\/upload-authorization/);
  assert.match(lib, /\/customer\/pickups\/\$\{encodeURIComponent\(pickupId\)\}\/photos\/\$\{encodeURIComponent\(photoId\)\}\/complete/);
  assert.match(lib, /\/customer\/pickups\/\$\{encodeURIComponent\(pickupId\)\}\/photos\/\$\{encodeURIComponent\(photoId\)\}\/media/);
  assert.doesNotMatch(lib, /\/uploads\/sign/);
});
