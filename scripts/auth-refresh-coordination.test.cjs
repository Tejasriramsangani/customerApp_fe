/* eslint-disable @typescript-eslint/no-require-imports -- Node test runner */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const ts = require('typescript');

function loadApiClient(fetchImpl, sharedValues) {
  const sourcePath = path.join(__dirname, '..', 'src', 'lib', 'api-client.ts');
  const source = fs.readFileSync(sourcePath, 'utf8');
  const compiled = ts.transpile(source, { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 });
  const values = sharedValues || new Map([
    ['aslikaata_customer_access_token', 'old-access'],
    ['aslikaata_customer_refresh_token', 'old-refresh'],
  ]);
  const localStorage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: (key) => values.delete(key),
  };
  const events = [];
  const moduleObject = { exports: {} };
  class TestSessionTokenStore {
    version = 0;
    async getTokens() {
      return {
        accessToken: values.get('aslikaata_customer_access_token') ?? null,
        refreshToken: values.get('aslikaata_customer_refresh_token') ?? null,
      };
    }
    async getSnapshot() { return { tokens: await this.getTokens(), version: this.version }; }
    async completeMigrationAfterAuthentication() { return true; }
    async setTokens(accessToken, refreshToken) {
      this.version += 1;
      values.set('aslikaata_customer_access_token', accessToken);
      if (refreshToken) values.set('aslikaata_customer_refresh_token', refreshToken);
    }
    async setTokensIfUnchanged(version, expectedRefreshToken, accessToken, refreshToken) {
      if (this.version !== version || values.get('aslikaata_customer_refresh_token') !== expectedRefreshToken) return false;
      this.version += 1;
      values.set('aslikaata_customer_access_token', accessToken);
      values.set('aslikaata_customer_refresh_token', refreshToken);
      return true;
    }
    async clearIfVersion(version, expectedRefreshToken) {
      if (this.version !== version || (expectedRefreshToken !== undefined && values.get('aslikaata_customer_refresh_token') !== expectedRefreshToken)) return false;
      await this.clear();
      return true;
    }
    async clearIfRefreshToken(expectedRefreshToken) {
      if (values.get('aslikaata_customer_refresh_token') !== expectedRefreshToken) return false;
      await this.clear();
      return true;
    }
    async clear() {
      this.version += 1;
      values.delete('aslikaata_customer_access_token');
      values.delete('aslikaata_customer_refresh_token');
    }
  }
  vm.runInNewContext(compiled, {
    module: moduleObject,
    exports: moduleObject.exports,
    process: { env: { NODE_ENV: 'production', NEXT_PUBLIC_API_URL: 'https://api.test/api/v1' } },
    window: {
      location: { hostname: 'app.test' },
      dispatchEvent: (event) => events.push(event.type),
      setTimeout,
      clearTimeout,
    },
    localStorage,
    fetch: fetchImpl,
    Headers,
    FormData,
    Response,
    Event,
    atob,
    CustomEvent: class extends Event { constructor(type, options = {}) { super(type); this.detail = options.detail; } },
    AbortController,
    crypto: require('node:crypto').webcrypto,
    TextEncoder,
    URLSearchParams,
    require: (specifier) => {
      if (specifier === './session-token-store') return { SessionTokenStore: TestSessionTokenStore };
      throw new Error(`Unexpected API client dependency: ${specifier}`);
    },
    setTimeout,
    clearTimeout,
    console,
  }, { filename: sourcePath });
  return { apiClient: moduleObject.exports.apiClient, values, events };
}

const apiResponse = (status, data) => new Response(JSON.stringify({
  success: status >= 200 && status < 300,
  data,
  error: status >= 400 ? { message: 'Request rejected' } : null,
  timestamp: new Date().toISOString(),
}), { status, headers: { 'Content-Type': 'application/json' } });

test('concurrent customer 401 responses share one refresh and bodyless GETs omit JSON content type', async () => {
  let refreshCalls = 0;
  const protectedHeaders = [];
  const fetchImpl = async (url, init = {}) => {
    if (String(url).endsWith('/auth/refresh')) {
      refreshCalls += 1;
      await new Promise((resolve) => setTimeout(resolve, 10));
      return apiResponse(200, { accessToken: 'new-access', refreshToken: 'new-refresh' });
    }
    const headers = new Headers(init.headers);
    protectedHeaders.push(headers);
    return headers.get('Authorization') === 'Bearer new-access'
      ? apiResponse(200, { ok: true })
      : apiResponse(401, null);
  };
  const { apiClient, values, events } = loadApiClient(fetchImpl);

  const [pickups, profile] = await Promise.all([
    apiClient.get('/customer/pickups'),
    apiClient.get('/customer/profile'),
  ]);

  assert.equal(refreshCalls, 1);
  assert.equal(pickups.success, true);
  assert.equal(profile.success, true);
  assert.equal(values.get('aslikaata_customer_access_token'), 'new-access');
  assert.equal(events.filter((name) => name === 'aslikaata:access-token-updated').length, 1);
  assert.equal(protectedHeaders.every((headers) => !headers.has('Content-Type')), true);
});

test('independent customer tabs converge on one refresh rotation', async () => {
  let refreshCalls = 0;
  const freshAccess = `header.${Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url')}.signature`;
  const fetchImpl = async (url, init = {}) => {
    if (String(url).endsWith('/auth/refresh')) {
      refreshCalls += 1;
      await new Promise((resolve) => setTimeout(resolve, 50));
      const request = JSON.parse(init.body);
      assert.match(request.requestId, /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
      return apiResponse(200, { accessToken: freshAccess, refreshToken: 'rotated-refresh' });
    }
    return new Headers(init.headers).get('Authorization') === `Bearer ${freshAccess}`
      ? apiResponse(200, { ok: true })
      : apiResponse(401, null);
  };
  const sharedValues = new Map([
    ['aslikaata_customer_access_token', 'old-access'],
    ['aslikaata_customer_refresh_token', 'old-refresh'],
  ]);
  const firstTab = loadApiClient(fetchImpl, sharedValues).apiClient;
  const secondTab = loadApiClient(fetchImpl, sharedValues).apiClient;
  const [first, second] = await Promise.all([
    firstTab.get('/customer/profile'),
    secondTab.get('/customer/pickups'),
  ]);
  assert.equal(refreshCalls, 1);
  assert.equal(first.success, true);
  assert.equal(second.success, true);
  assert.equal(sharedValues.get('aslikaata_customer_refresh_token'), 'rotated-refresh');
});

test('customer startup silently rotates a token near expiry', async () => {
  let refreshCalls = 0;
  const { apiClient, values } = loadApiClient(async (url) => {
    assert.match(String(url), /\/auth\/refresh$/);
    refreshCalls += 1;
    return apiResponse(200, { accessToken: 'restored-access', refreshToken: 'restored-refresh' });
  });
  assert.equal(await apiClient.getValidAccessToken(), 'restored-access');
  assert.equal(refreshCalls, 1);
  assert.equal(values.get('aslikaata_customer_access_token'), 'restored-access');
  assert.equal(values.get('aslikaata_customer_refresh_token'), 'restored-refresh');
});

test('customer session recovers silently after connectivity returns', async () => {
  let online = false;
  let refreshCalls = 0;
  const recoveredToken = `header.${Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url')}.signature`;
  const fetchImpl = async (url, init = {}) => {
    if (String(url).endsWith('/auth/refresh')) {
      if (!online) throw new Error('temporary network failure');
      refreshCalls += 1;
      return apiResponse(200, { accessToken: recoveredToken, refreshToken: 'recovered-refresh' });
    }
    const headers = new Headers(init.headers);
    return headers.get('Authorization') === `Bearer ${recoveredToken}`
      ? apiResponse(200, { items: [] })
      : apiResponse(401, null);
  };
  const { apiClient, values, events } = loadApiClient(fetchImpl);

  assert.equal(await apiClient.getValidAccessToken(), 'old-access');
  assert.equal(values.get('aslikaata_customer_refresh_token'), 'old-refresh');
  online = true;
  assert.equal(await apiClient.getValidAccessToken(), recoveredToken);
  assert.equal((await apiClient.get('/customer/pickups')).success, true);
  assert.equal(refreshCalls, 1);
  assert.equal(values.get('aslikaata_customer_refresh_token'), 'recovered-refresh');
  assert.equal(events.filter((name) => name === 'aslikaata:access-token-updated').length, 1);
});

test('customer explicit logout revokes by refresh token before clearing local tokens', async () => {
  const requests = [];
  const { apiClient, values } = loadApiClient(async (url, init = {}) => {
    requests.push({ url: String(url), method: init.method, authorization: new Headers(init.headers).get('Authorization'), body: init.body });
    return apiResponse(200, { loggedOut: true });
  });

  await apiClient.revokeSession();
  await apiClient.clearTokens();

  assert.equal(requests.length, 1);
  assert.match(requests[0].url, /\/auth\/revoke$/);
  assert.equal(requests[0].method, 'POST');
  assert.equal(requests[0].authorization, null);
  assert.equal(JSON.parse(requests[0].body).refreshToken, 'old-refresh');
  assert.equal(values.has('aslikaata_customer_access_token'), false);
  assert.equal(values.has('aslikaata_customer_refresh_token'), false);
});

test('customer refresh completion cannot overwrite a newer login or resurrect a logout', async (t) => {
  const expiredAccess = `header.${Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) - 1 })).toString('base64url')}.signature`;
  await t.test('account switch wins over the old refresh response', async () => {
    let resolveRefresh;
    const { apiClient, values } = loadApiClient((url) => {
      if (String(url).endsWith('/auth/refresh')) return new Promise((resolve) => { resolveRefresh = resolve; });
      return apiResponse(200, {});
    });
    await apiClient.setTokens(expiredAccess, 'old-refresh');
    const pending = apiClient.getValidAccessToken();
    for (let count = 0; count < 20 && !resolveRefresh; count += 1) await new Promise((resolve) => setTimeout(resolve, 10));
    await apiClient.setTokens('new-login-access', 'new-login-refresh');
    resolveRefresh(apiResponse(200, { accessToken: 'stale-refreshed-access', refreshToken: 'stale-refreshed-refresh' }));
    assert.equal(await pending, 'new-login-access');
    assert.equal(values.get('aslikaata_customer_access_token'), 'new-login-access');
    assert.equal(values.get('aslikaata_customer_refresh_token'), 'new-login-refresh');
  });

  await t.test('logout wins over the old refresh response', async () => {
    let resolveRefresh;
    const { apiClient, values } = loadApiClient((url) => {
      if (String(url).endsWith('/auth/refresh')) return new Promise((resolve) => { resolveRefresh = resolve; });
      return apiResponse(200, {});
    });
    await apiClient.setTokens(expiredAccess, 'old-refresh');
    const pending = apiClient.getValidAccessToken();
    for (let count = 0; count < 20 && !resolveRefresh; count += 1) await new Promise((resolve) => setTimeout(resolve, 10));
    await apiClient.clearTokens();
    resolveRefresh(apiResponse(200, { accessToken: 'stale-refreshed-access', refreshToken: 'stale-refreshed-refresh' }));
    assert.equal(await pending, null);
    assert.equal(values.has('aslikaata_customer_access_token'), false);
    assert.equal(values.has('aslikaata_customer_refresh_token'), false);
  });
});

test('customer does not replay an authenticated non-idempotent POST after refreshing', async () => {
  const calls = [];
  const validAccess = `header.${Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url')}.signature`;
  const { apiClient } = loadApiClient(async (url, init = {}) => {
    calls.push({ url: String(url), method: init.method, body: init.body });
    return String(url).endsWith('/auth/refresh')
      ? apiResponse(200, { accessToken: 'new-access', refreshToken: 'new-refresh' })
      : apiResponse(401, null);
  });
  await apiClient.setTokens(validAccess, 'old-refresh');
  const result = await apiClient.post('/customer/pickups', { pickup: true });
  assert.equal(result.status, 401);
  assert.equal(calls.filter((call) => call.url.endsWith('/customer/pickups')).length, 1);
  assert.equal(calls.filter((call) => call.url.endsWith('/auth/refresh')).length, 1);
});

test('customer refresh network failure preserves the session; terminal rejection clears it', async (t) => {
  await t.test('network failure', async () => {
    const fetchImpl = async (url) => {
      if (String(url).endsWith('/auth/refresh')) throw new Error('temporary network failure');
      return apiResponse(401, null);
    };
    const { apiClient, values, events } = loadApiClient(fetchImpl);
    await apiClient.get('/customer/pickups');
    assert.equal(values.get('aslikaata_customer_access_token'), 'old-access');
    assert.equal(values.get('aslikaata_customer_refresh_token'), 'old-refresh');
    assert.equal(events.includes('aslikaata:auth-expired'), false);
  });

  await t.test('terminal 401', async () => {
    const fetchImpl = async (url) => String(url).endsWith('/auth/refresh')
      ? apiResponse(401, null)
      : apiResponse(401, null);
    const { apiClient, values, events } = loadApiClient(fetchImpl);
    await apiClient.get('/customer/pickups');
    assert.equal(values.has('aslikaata_customer_access_token'), false);
    assert.equal(values.has('aslikaata_customer_refresh_token'), false);
    assert.equal(events.includes('aslikaata:auth-expired'), true);
  });

  for (const status of [500, 503]) {
    await t.test(`refresh HTTP ${status} preserves the session`, async () => {
      const fetchImpl = async (url) => String(url).endsWith('/auth/refresh')
        ? apiResponse(status, null)
        : apiResponse(401, null);
      const { apiClient, values, events } = loadApiClient(fetchImpl);
      await apiClient.get('/customer/pickups');
      assert.equal(values.get('aslikaata_customer_access_token'), 'old-access');
      assert.equal(values.get('aslikaata_customer_refresh_token'), 'old-refresh');
      assert.equal(events.includes('aslikaata:auth-expired'), false);
    });
  }
});

function loadSessionTokenStore({ isNative, secureStorage, webStorage }) {
  const sourcePath = path.join(__dirname, '..', 'src', 'lib', 'session-token-store.ts');
  const source = fs.readFileSync(sourcePath, 'utf8');
  const compiled = ts.transpile(source, { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 });
  const moduleObject = { exports: {} };
  vm.runInNewContext(compiled, {
    module: moduleObject,
    exports: moduleObject.exports,
    window: {},
    require: (specifier) => {
      if (specifier === '@capacitor/core') return { Capacitor: { isNativePlatform: () => isNative } };
      if (specifier === '@aparajita/capacitor-secure-storage') return { SecureStorage: secureStorage };
      throw new Error(`Unexpected secure-store dependency: ${specifier}`);
    },
  }, { filename: sourcePath });
  return new moduleObject.exports.SessionTokenStore({
    accessKey: 'legacy-access',
    refreshKey: 'legacy-refresh',
    securePrefix: 'customer-auth-',
    isNative: () => isNative,
    secureStorage,
    webStorage,
  });
}

test('native customer token storage migrates plaintext once and survives store recreation', async () => {
  const webValues = new Map([['legacy-access', 'access-one'], ['legacy-refresh', 'refresh-one']]);
  const secureValues = new Map();
  let prefix = '';
  const secureStorage = {
    setKeyPrefix: async (value) => { prefix = value; },
    getItem: async (key) => secureValues.get(prefix + key) ?? null,
    setItem: async (key, value) => secureValues.set(prefix + key, value),
    removeItem: async (key) => secureValues.delete(prefix + key),
  };
  const webStorage = {
    getItem: (key) => webValues.get(key) ?? null,
    setItem: (key, value) => webValues.set(key, value),
    removeItem: (key) => webValues.delete(key),
  };
  const firstLaunch = loadSessionTokenStore({ isNative: true, secureStorage, webStorage });

  assert.equal(JSON.stringify(await firstLaunch.getTokens()), JSON.stringify({ accessToken: 'access-one', refreshToken: 'refresh-one' }));
  assert.equal(webValues.has('legacy-access'), true);
  assert.equal(secureValues.size, 0);
  assert.equal(await firstLaunch.completeMigrationAfterAuthentication(), true);
  assert.equal(webValues.has('legacy-access'), false);
  assert.equal(webValues.has('legacy-refresh'), false);

  const afterRestart = loadSessionTokenStore({ isNative: true, secureStorage, webStorage });
  assert.equal(JSON.stringify(await afterRestart.getTokens()), JSON.stringify({ accessToken: 'access-one', refreshToken: 'refresh-one' }));
  await afterRestart.setTokens('access-two', 'refresh-two');
  assert.equal(JSON.stringify(await loadSessionTokenStore({ isNative: true, secureStorage, webStorage }).getTokens()), JSON.stringify({
    accessToken: 'access-two',
    refreshToken: 'refresh-two',
  }));
  await afterRestart.clear();
  assert.equal(JSON.stringify(await loadSessionTokenStore({ isNative: true, secureStorage, webStorage }).getTokens()), JSON.stringify({
    accessToken: null,
    refreshToken: null,
  }));
});

test('native token storage leaves the legacy pair intact if secure migration cannot be committed', async () => {
  const webValues = new Map([['legacy-access', 'legacy-access-value'], ['legacy-refresh', 'legacy-refresh-value']]);
  const secureStorage = {
    setKeyPrefix: async () => {},
    getItem: async () => null,
    setItem: async () => { throw new Error('keystore unavailable'); },
    removeItem: async () => {},
  };
  const webStorage = {
    getItem: (key) => webValues.get(key) ?? null,
    setItem: (key, value) => webValues.set(key, value),
    removeItem: (key) => webValues.delete(key),
  };
  const store = loadSessionTokenStore({ isNative: true, secureStorage, webStorage });

  assert.equal(JSON.stringify(await store.getTokens()), JSON.stringify({ accessToken: 'legacy-access-value', refreshToken: 'legacy-refresh-value' }));
  await assert.rejects(store.completeMigrationAfterAuthentication(), /keystore unavailable/);
  assert.equal(webValues.get('legacy-access'), 'legacy-access-value');
  assert.equal(webValues.get('legacy-refresh'), 'legacy-refresh-value');
});

test('browser token storage uses one live shared record and migrates the legacy pair', async () => {
  const webValues = new Map([['legacy-access', 'access-one'], ['legacy-refresh', 'refresh-one']]);
  const secureStorage = { setKeyPrefix: async () => {}, getItem: async () => null, setItem: async () => {}, removeItem: async () => {} };
  const webStorage = {
    getItem: (key) => webValues.get(key) ?? null,
    setItem: (key, value) => webValues.set(key, value),
    removeItem: (key) => webValues.delete(key),
  };
  const firstTab = loadSessionTokenStore({ isNative: false, secureStorage, webStorage });
  const secondTab = loadSessionTokenStore({ isNative: false, secureStorage, webStorage });
  assert.deepEqual({ ...await firstTab.getTokens() }, { accessToken: 'access-one', refreshToken: 'refresh-one' });
  assert.equal(webValues.has('legacy-access'), false);
  assert.equal(webValues.has('legacy-refresh'), false);
  assert.equal(await firstTab.setTokensIfUnchanged((await firstTab.getSnapshot()).version, 'refresh-one', 'access-two', 'refresh-two'), true);
  assert.deepEqual({ ...await secondTab.getTokens() }, { accessToken: 'access-two', refreshToken: 'refresh-two' });
  assert.equal(webValues.has('customer-auth-session_tokens'), true);
});

test('native migration discards corrupted secure state but waits for authentication before deleting legacy tokens', async () => {
  const webValues = new Map([['legacy-access', 'valid-access'], ['legacy-refresh', 'valid-refresh']]);
  const secureValues = new Map([['customer-auth-session_tokens', 'not-json']]);
  let prefix = '';
  const secureStorage = {
    setKeyPrefix: async (value) => { prefix = value; },
    getItem: async (key) => secureValues.get(prefix + key) ?? null,
    setItem: async (key, value) => secureValues.set(prefix + key, value),
    removeItem: async (key) => secureValues.delete(prefix + key),
  };
  const webStorage = {
    getItem: (key) => webValues.get(key) ?? null,
    setItem: (key, value) => webValues.set(key, value),
    removeItem: (key) => webValues.delete(key),
  };
  const store = loadSessionTokenStore({ isNative: true, secureStorage, webStorage });
  assert.deepEqual({ ...await store.getTokens() }, { accessToken: 'valid-access', refreshToken: 'valid-refresh' });
  assert.equal(secureValues.has('customer-auth-session_tokens'), false);
  assert.equal(webValues.has('legacy-refresh'), true);
  await store.completeMigrationAfterAuthentication();
  assert.equal(secureValues.has('customer-auth-session_tokens'), true);
  assert.equal(webValues.has('legacy-refresh'), false);
});
