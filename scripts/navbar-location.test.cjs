/* eslint-disable @typescript-eslint/no-require-imports -- Node test runner. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const code = ts.transpileModule(fs.readFileSync(path.join(__dirname, '../src/lib/navbar-location.ts'), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const loaded = { exports: {} };
new Function('exports', code)(loaded.exports);
const { navbarLocation } = loaded.exports;
const location = (values = {}) => ({ areaName: '', city: '', state: '', pincode: '', formattedAddress: '', ...values });

test('prefers street over door number and removes repeated primary and locality fragments', () => {
  const input = location({ areaName: '21-12-9/A', city: 'Vijayawada', houseNumber: '21-12-9/A',
    formattedAddress: '21-12-9/A, Bapuji Street, Bapuji Street, Pasupu Thota, pasupu thota, Madhura Nagar, Vijayawada' });
  const before = JSON.stringify(input);
  assert.deepEqual(navbarLocation(input), { primary: 'Bapuji Street', secondary: 'Pasupu Thota, Madhura Nagar' });
  assert.equal(JSON.stringify(input), before);
});
test('saved labels keep locality context and strip door numbers', () => {
  assert.deepEqual(navbarLocation(location({ addressLabel: 'Home', areaName: '21-12-9/A', city: 'Vijayawada',
    formattedAddress: '21-12-9/A Bapuji Street, Madhura Nagar, Vijayawada' })),
  { primary: 'Home', secondary: 'Bapuji Street, Madhura Nagar' });
});
test('uses locality over city, deduplicates case and preserves numbered street names', () => {
  assert.deepEqual(navbarLocation(location({ areaName: 'Vijayawada', city: 'Vijayawada',
    formattedAddress: '2nd Street, 2ND STREET, Vijayawada' })),
  { primary: '2nd Street', secondary: 'Vijayawada' });
});
test('strips repeated primary within combined address fragments and ignores map codes', () => {
  assert.deepEqual(navbarLocation(location({ areaName: 'Benz Circle', city: 'Vijayawada',
    formattedAddress: 'FM23+X8 Benz Circle Labbipet, Labbipet, Vijayawada' })),
  { primary: 'Benz Circle', secondary: 'Labbipet, Vijayawada' });
});
test('empty and city-only locations have useful non-repeating prompts', () => {
  assert.deepEqual(navbarLocation(location()), { primary: 'Select Location', secondary: 'Tap to choose address' });
  assert.deepEqual(navbarLocation(location({ city: 'Vijayawada', formattedAddress: 'Vijayawada' })),
    { primary: 'Vijayawada', secondary: 'Tap to choose address' });
});
test('switching saved addresses carries each label without losing the complete address', () => {
  const helpers = {};
  const source = ts.transpileModule(fs.readFileSync(path.join(__dirname, '../src/lib/address-helpers.ts'), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  new Function('exports', 'require', source)(helpers, () => ({ apiClient: {} }));
  const address = { line1: 'Bapuji Street, Madhura Nagar', line2: 'Pasupu Thota',
    city: 'Vijayawada', state: 'Andhra Pradesh', pincode: '520001', houseNumber: '21-12-9/A' };
  for (const [label, labelName, expected] of [['HOME', '', 'Home'], ['WORK', '', 'Work'], ['OTHER', 'Studio', 'Studio']]) {
    const selected = helpers.addressToLocation({ ...address, label, labelName, _id: label });
    assert.equal(navbarLocation(selected).primary, expected);
    assert.equal(selected.formattedAddress, 'Pasupu Thota, Bapuji Street, Madhura Nagar');
    assert.equal(selected.houseNumber, address.houseNumber);
    assert.equal(selected.addressId, label);
  }
  const unlabeled = helpers.addressToLocation(address);
  assert.equal(unlabeled.addressLabel, undefined);
  assert.equal(navbarLocation(unlabeled).primary, 'Bapuji Street');
});
