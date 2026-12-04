/* eslint-disable @typescript-eslint/no-require-imports -- Node test runner */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const ts = require('typescript');

function loadTracker() {
  const sourcePath = path.join(__dirname, '..', 'src', 'lib', 'session-activity.ts');
  const compiled = ts.transpile(fs.readFileSync(sourcePath, 'utf8'), {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022,
  });
  const handlers = new Map();
  let now = 1_000_000;
  const visibility = { value: 'visible' };
  const connectivity = { value: true };
  class FakeDate extends Date { static now() { return now; } }
  const window = {
    addEventListener: (name, handler) => handlers.set(name, handler),
    removeEventListener: (name, handler) => { if (handlers.get(name) === handler) handlers.delete(name); },
  };
  const document = {};
  Object.defineProperty(document, 'visibilityState', { get: () => visibility.value });
  const navigator = {};
  Object.defineProperty(navigator, 'onLine', { get: () => connectivity.value });
  const moduleObject = { exports: {} };
  vm.runInNewContext(compiled, {
    module: moduleObject,
    exports: moduleObject.exports,
    window,
    document,
    navigator,
    Date: FakeDate,
  }, { filename: sourcePath });
  return {
    install: moduleObject.exports.installSessionActivityTracking,
    fire: (event) => handlers.get(event)?.(),
    setTime: (value) => { now = value; },
    advance: (delta) => { now += delta; },
    setVisible: (value) => { visibility.value = value ? 'visible' : 'hidden'; },
    setOnline: (value) => { connectivity.value = value; },
    handlerCount: () => handlers.size,
  };
}
const settle = () => new Promise((resolve) => setImmediate(resolve));

test('session activity extends idle deadlines only for foreground human input', async () => {
  const tracker = loadTracker();
  let records = 0;
  const cleanup = tracker.install(true, async () => { records += 1; });
  tracker.fire('pointerdown');
  await settle();
  assert.equal(records, 1);

  tracker.advance(60_000);
  tracker.setVisible(false);
  tracker.fire('pointerdown');
  await settle();
  tracker.setVisible(true);
  tracker.setOnline(false);
  tracker.fire('keydown');
  await settle();
  assert.equal(records, 1);

  tracker.setOnline(true);
  tracker.fire('online');
  await settle();
  assert.equal(records, 1);
  tracker.advance(4 * 60_000);
  tracker.fire('touchstart');
  await settle();
  assert.equal(records, 2);
  cleanup();
  assert.equal(tracker.handlerCount(), 0);
});

test('failed activity writes retry on later input without changing local session state', async () => {
  const tracker = loadTracker();
  let attempts = 0;
  const cleanup = tracker.install(true, async () => {
    attempts += 1;
    if (attempts === 1) throw new Error('temporary network outage');
  });
  tracker.fire('pointerdown');
  await settle();
  tracker.advance(10_000);
  tracker.fire('keydown');
  await settle();
  assert.equal(attempts, 1);
  tracker.advance(20_000);
  tracker.fire('keydown');
  await settle();
  assert.equal(attempts, 2);
  cleanup();
});
