const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const source = fs.readFileSync(path.join(__dirname, '../src/lib/photo-upload.ts'), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const photoModule = {};
new Function('require', 'exports', compiled)((name) => {
  if (name === './api-client') return { apiClient: {}, getApiErrorMessage: () => '' };
  throw new Error(`Unexpected dependency ${name}`);
}, photoModule);

const authorization = {
  maxBytes: 1024, maxMb: 1, uploadUrl: 'https://upload.invalid', apiKey: 'test',
  timestamp: 1, folder: 'test', publicId: 'test', deliveryType: 'authenticated',
  overwrite: false, allowedFormats: 'jpg', signature: 'test',
};

test('an active customer photo upload aborts without completing verification', async () => {
  let request;
  const original = globalThis.XMLHttpRequest;
  globalThis.XMLHttpRequest = class {
    constructor() { request = this; this.upload = {}; }
    open() {}
    send() { this.sent = true; }
    abort() { this.aborted = true; this.onabort?.(); }
  };
  try {
    const controller = new AbortController();
    const pending = photoModule.uploadAuthorizedCustomerPhoto(authorization, new Blob(['photo']), () => {}, controller.signal);
    assert.equal(request.sent, true);
    controller.abort();
    await assert.rejects(pending, { name: 'AbortError' });
    assert.equal(request.aborted, true);
  } finally {
    globalThis.XMLHttpRequest = original;
  }
});

test('a pre-cancelled upload cannot send a Cloudinary request', async () => {
  let sent = false;
  const original = globalThis.XMLHttpRequest;
  globalThis.XMLHttpRequest = class {
    constructor() { this.upload = {}; }
    open() {}
    send() { sent = true; }
  };
  try {
    const controller = new AbortController();
    controller.abort();
    await assert.rejects(
      photoModule.uploadAuthorizedCustomerPhoto(authorization, new Blob(['photo']), () => {}, controller.signal),
      { name: 'AbortError' },
    );
    assert.equal(sent, false);
  } finally {
    globalThis.XMLHttpRequest = original;
  }
});
