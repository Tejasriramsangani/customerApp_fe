const assert = require('node:assert/strict');
const { test } = require('node:test');

const COLLECTION_STATUSES = new Set(['VERIFIED', 'IN_PROGRESS', 'MEASURED']);
const SUMMARY_STATUSES = new Set(['SUMMARY_READY']);
const PAYMENT_STAGE_STATUSES = new Set(['CUSTOMER_CONFIRMED', 'PAYMENT_PENDING', 'SETTLED', 'COMPLETED']);

function resolveBannerStage(status) {
  if (status === 'ARRIVED') return 'arrival';
  if (COLLECTION_STATUSES.has(status)) return 'collection';
  if (SUMMARY_STATUSES.has(status)) return 'summary';
  if (PAYMENT_STAGE_STATUSES.has(status)) return 'payment';
  return null;
}

test('AK-P0-13..15 maps pickup statuses to authoritative Customer Home card stages', () => {
  assert.equal(resolveBannerStage('ARRIVED'), 'arrival');
  assert.equal(resolveBannerStage('VERIFIED'), 'collection');
  assert.equal(resolveBannerStage('IN_PROGRESS'), 'collection');
  assert.equal(resolveBannerStage('MEASURED'), 'collection');
  assert.equal(resolveBannerStage('SUMMARY_READY'), 'summary');
  assert.equal(resolveBannerStage('CUSTOMER_CONFIRMED'), 'payment');
  assert.equal(resolveBannerStage('PAYMENT_PENDING'), 'payment');
  assert.equal(resolveBannerStage('SETTLED'), 'payment');
  assert.equal(resolveBannerStage('COMPLETED'), 'payment');
  assert.equal(resolveBannerStage('CANCELLED'), null);
});
