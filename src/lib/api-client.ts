/**
 * ASLI KAATA API Client
 * Configured with automatic JWT Bearer injection, 401 refresh token rotation,
 * and real-time backend server health & downtime detection.
 */

import { SessionTokenStore } from './session-token-store';

const LOCAL_API_URL = 'http://localhost:4000/api/v1';
const LOCAL_SOCKET_URL = 'http://localhost:4000';
const PRODUCTION_API_URL = 'https://api.aslikaata.in/api/v1';

function normalizeApiBaseUrl(value: string): string {
  const base = value.trim().replace(/\/+$/, '').replace(/(?:\/api\/v1)+$/i, '');
  return `${base}/api/v1`;
}

function configuredLoopbackUrl(value?: string): string | null {
  try {
    const url = new URL(value || '');
    return url.protocol === 'http:' && ['localhost', '127.0.0.1', '::1'].includes(url.hostname)
      ? url.origin
      : null;
  } catch {
    return null;
  }
}

const CONFIGURED_API_URL = normalizeApiBaseUrl(
  process.env.NEXT_PUBLIC_API_URL ||
    (process.env.NODE_ENV === 'development' ? LOCAL_API_URL : PRODUCTION_API_URL),
);
const LOCAL_CONFIGURED_API_URL = configuredLoopbackUrl(process.env.NEXT_PUBLIC_API_URL)
  ? normalizeApiBaseUrl(process.env.NEXT_PUBLIC_API_URL!)
  : null;
const LOCAL_CONFIGURED_SOCKET_URL = configuredLoopbackUrl(process.env.NEXT_PUBLIC_SOCKET_URL);
type CapacitorWindow = Window & { Capacitor?: { isNativePlatform?: () => boolean } };
const isNativeCapacitorApp = () => {
  if (typeof window === 'undefined') return false;
  const capacitor = (window as CapacitorWindow).Capacitor;
  return capacitor?.isNativePlatform?.() ?? window.location?.protocol === 'capacitor:';
};
export const getApiBaseUrl = () => {
  if (
    process.env.NODE_ENV === 'development' &&
    typeof window !== 'undefined' &&
    !isNativeCapacitorApp() &&
    ['localhost', '127.0.0.1', '::1'].includes(window.location?.hostname || '')
  ) {
    return LOCAL_CONFIGURED_API_URL || LOCAL_API_URL;
  }
  return CONFIGURED_API_URL;
};

const customerTokens = new SessionTokenStore({
  accessKey: 'aslikaata_customer_access_token',
  refreshKey: 'aslikaata_customer_refresh_token',
  securePrefix: 'aslikaata_customer_auth_',
});
const CUSTOMER_REFRESH_LOCK = 'aslikaata.customer.refresh.v1';

export const getSocketBaseUrl = () => {
  if (
    process.env.NODE_ENV === 'development' &&
    typeof window !== 'undefined' &&
    !isNativeCapacitorApp() &&
    ['localhost', '127.0.0.1', '::1'].includes(window.location?.hostname || '')
  ) {
    return LOCAL_CONFIGURED_SOCKET_URL || LOCAL_SOCKET_URL;
  }
  const configuredSocketUrl = process.env.NEXT_PUBLIC_SOCKET_URL?.trim();
  return (configuredSocketUrl || getApiBaseUrl()).replace(/(?:\/api\/v1)?\/?$/i, '');
};

export interface ApiResponse<T = any> {
  success: boolean;
  data: T;
  error?: { message?: string | string[]; details?: { code?: string } | null } | string | null;
  timestamp: string;
  status?: number;
}

export const getApiErrorMessage = (error: unknown, fallback = 'Request failed'): string => {
  if (typeof error === 'string') return error;
  if (error && typeof error === 'object' && 'message' in error) {
    const message = (error as { message?: unknown }).message;
    if (Array.isArray(message)) return message.map(String).join(', ');
    if (message != null) return String(message);
  }
  return fallback;
};

export const normalizeMobile = (mobile: string) => mobile.replace(/\D/g, '').slice(-10);

type ServerStatusListener = (isDown: boolean, details?: string) => void;

class ApiClient {
  private preview?: (endpoint: string, options: RequestInit) => Promise<ApiResponse>;
  public installUiPreview(transport: (endpoint: string, options: RequestInit) => Promise<ApiResponse>) {
    if (process.env.NODE_ENV !== 'development' || typeof window === 'undefined' ||
        window.location.origin !== 'http://127.0.0.1:3010' || window.location.pathname !== '/ui-preview') {
      throw new Error('Preview requires the isolated local server.');
    }
    this.preview = transport;
  }
  public isUiPreview() { return !!this.preview; }
  private statusListeners: Set<ServerStatusListener> = new Set();
  private refreshPromise: Promise<string | null> | null = null;
  private expiryPromise: Promise<void> | null = null;
  public isServerDown: boolean = false;
  public lastErrorDetails: string = '';

  public onServerStatusChange(listener: ServerStatusListener) {
    this.statusListeners.add(listener);
    return () => {
      this.statusListeners.delete(listener);
    };
  }

  private notifyStatus(isDown: boolean, details?: string) {
    this.isServerDown = isDown;
    if (details) this.lastErrorDetails = details;
    this.statusListeners.forEach((fn) => fn(isDown, details));
  }

  public async checkHealth(): Promise<boolean> {
    if (this.preview) return true;
    const apiBaseUrl = getApiBaseUrl();
    const rootUrl = apiBaseUrl.replace(/\/api\/v1\/?$/, '');
    try {
      const res = await fetch(`${rootUrl}/health`, { method: 'GET', cache: 'no-store' });
      if (res.ok) {
        this.notifyStatus(false);
        return true;
      }
    } catch {}
    try {
      const catalog = await fetch(`${apiBaseUrl}/catalog`, { method: 'GET', cache: 'no-store' });
      if (catalog.ok) {
        this.notifyStatus(false);
        return true;
      }
    } catch {
      // Both probes failed.
    }
    this.notifyStatus(true, 'Server unreachable or undergoing maintenance');
    return false;
  }

  public async getAccessToken(): Promise<string | null> {
    return (await customerTokens.getTokens()).accessToken;
  }

  public async getRefreshToken(): Promise<string | null> {
    return (await customerTokens.getTokens()).refreshToken;
  }

  public getSessionTokens() {
    return customerTokens.getTokens();
  }

  public setTokens(accessToken: string, refreshToken?: string) {
    return customerTokens.setTokens(accessToken, refreshToken);
  }

  public async clearTokens() {
    if (this.preview) return;
    try {
      await customerTokens.clear();
    } finally {
      if (typeof window !== 'undefined') localStorage.removeItem('aslikaata_customer_profile');
    }
  }

  private expireSession(message = 'Your session expired. Sign in again to continue.', version?: number, expectedRefreshToken?: string | null) {
    if (this.expiryPromise) return this.expiryPromise;
    const pending = (version === undefined
      ? this.clearTokens().then(() => true)
      : customerTokens.clearIfVersion(version, expectedRefreshToken).then((cleared) => {
        if (cleared && typeof window !== 'undefined') localStorage.removeItem('aslikaata_customer_profile');
        return cleared;
      })).catch(() => false).then((cleared) => {
      if (cleared && typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('aslikaata:auth-expired', { detail: { message } }));
      }
    });
    const expiry = pending.finally(() => {
      if (this.expiryPromise === expiry) this.expiryPromise = null;
    });
    this.expiryPromise = expiry;
    return expiry;
  }

  private async withRefreshLock<T>(operation: () => Promise<T>): Promise<T> {
    if (typeof navigator !== 'undefined' && navigator.locks) {
      return navigator.locks.request(CUSTOMER_REFRESH_LOCK, { mode: 'exclusive' }, operation);
    }
    if (typeof window === 'undefined') return operation();

    const owner = this.newRequestId();
    const lockKey = `${CUSTOMER_REFRESH_LOCK}:lease`;
    try { void localStorage.getItem(lockKey); } catch { return operation(); }
    const deadline = Date.now() + 15_000;
    while (Date.now() < deadline) {
      const now = Date.now();
      let held: { owner?: string; expiresAt?: number } | null = null;
      try { held = JSON.parse(localStorage.getItem(lockKey) || 'null'); } catch { held = null; }
      if (!held?.owner || !Number.isFinite(held.expiresAt) || (held.expiresAt || 0) <= now) {
        localStorage.setItem(lockKey, JSON.stringify({ owner, expiresAt: now + 20_000 }));
        let confirmed: { owner?: string } | null = null;
        try { confirmed = JSON.parse(localStorage.getItem(lockKey) || 'null'); } catch { confirmed = null; }
        if (confirmed?.owner === owner) {
          await new Promise((resolve) => setTimeout(resolve, 20));
          try {
            const latest = JSON.parse(localStorage.getItem(lockKey) || 'null');
            if (latest?.owner === owner) return await operation();
          } finally {
            try {
              const latest = JSON.parse(localStorage.getItem(lockKey) || 'null');
              if (latest?.owner === owner) localStorage.removeItem(lockKey);
            } catch { /* storage cleanup can be retried on the next refresh */ }
          }
        }
      }
      await new Promise((resolve) => setTimeout(resolve, 35 + Math.floor(Math.random() * 35)));
    }
    // The backend request ID still makes overlapping fallback refresh attempts idempotent.
    return operation();
  }

  private newRequestId(): string {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
      const value = Math.floor(Math.random() * 16);
      return (char === 'x' ? value : (value & 0x3) | 0x8).toString(16);
    });
  }

  private async refreshRequestId(refreshToken: string): Promise<string> {
    const namespace = Uint8Array.from('6ba7b8119dad11d180b400c04fd430c8'.match(/../g) || [], (byte) => parseInt(byte, 16));
    const tokenBytes = new TextEncoder().encode(refreshToken);
    const input = new Uint8Array(namespace.length + tokenBytes.length);
    input.set(namespace);
    input.set(tokenBytes, namespace.length);
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-1', input));
    digest[6] = (digest[6] & 0x0f) | 0x50;
    digest[8] = (digest[8] & 0x3f) | 0x80;
    const hex = Array.from(digest.slice(0, 16), (byte) => byte.toString(16).padStart(2, '0')).join('');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  }

  private async refreshAccessToken(observedAccessToken?: string): Promise<string | null> {
    if (this.refreshPromise) return this.refreshPromise;
    const pending = this.withRefreshLock(async (): Promise<string | null> => {
      try {
        const snapshot = await customerTokens.getSnapshot();
        const { accessToken, refreshToken } = snapshot.tokens;
        if (observedAccessToken && accessToken && accessToken !== observedAccessToken) return accessToken;
        if (!observedAccessToken && accessToken && !this.isAccessTokenNearExpiry(accessToken)) return accessToken;
        if (!refreshToken) {
          await this.expireSession(undefined, snapshot.version, null);
          return null;
        }
        const requestId = await this.refreshRequestId(refreshToken);
        const controller = new AbortController();
        const timeout = window.setTimeout(() => controller.abort(), 15_000);
        let res: Response;
        try {
          res = await fetch(`${getApiBaseUrl()}/auth/refresh`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ refreshToken, requestId }),
            signal: controller.signal,
          });
        } finally {
          window.clearTimeout(timeout);
        }

        if (!res.ok) {
          if ([400, 401, 403].includes(res.status)) await this.expireSession(undefined, snapshot.version, refreshToken);
          return null;
        }

        const json: ApiResponse<{ accessToken: string; refreshToken: string }> = await res.json();
        if (json.success && json.data.accessToken && json.data.refreshToken) {
          const applied = await customerTokens.setTokensIfUnchanged(
            snapshot.version, refreshToken, json.data.accessToken, json.data.refreshToken,
          );
          if (applied && typeof window !== 'undefined') window.dispatchEvent(new Event('aslikaata:access-token-updated'));
          const current = await customerTokens.getTokens();
          return applied ? json.data.accessToken : current.accessToken;
        }
        return null;
      } catch {
        // Preserve the session during temporary network failures; a later request can retry.
        return null;
      }
    });
    this.refreshPromise = pending;
    try {
      return await pending;
    } finally {
      if (this.refreshPromise === pending) this.refreshPromise = null;
    }
  }

  private isAccessTokenNearExpiry(token: string): boolean {
    try {
      const encoded = token.split('.')[1];
      if (!encoded) return true;
      const payload = JSON.parse(atob(encoded.replace(/-/g, '+').replace(/_/g, '/')));
      return typeof payload.exp !== 'number' || Date.now() >= payload.exp * 1000 - 30_000;
    } catch {
      return true;
    }
  }

  public async getValidAccessToken(): Promise<string | null> {
    const token = await this.getAccessToken();
    if (token && !this.isAccessTokenNearExpiry(token)) return token;
    const refreshed = await this.refreshAccessToken();
    if (refreshed) return refreshed;
    const current = await this.getAccessToken();
    return current === token ? token : current;
  }

  /** Force a single-flight rotation for a socket reauthorization or app resume. */
  public refreshSession(): Promise<string | null> {
    return this.refreshAccessToken();
  }

  public async request<T = any>(
    endpoint: string,
    options: RequestInit = {},
    isRetry = false
  ): Promise<ApiResponse<T>> {
    if (this.preview) return this.preview(endpoint, options) as Promise<ApiResponse<T>>;
    const url = endpoint.startsWith('http') ? endpoint : `${getApiBaseUrl()}${endpoint.startsWith('/') ? '' : '/'}${endpoint}`;
    const isLocationRequest = endpoint.startsWith('/geo/');
    
    const headers = new Headers(options.headers || {});
    const hasBody = options.body != null;
    const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
    if (hasBody && !headers.has('Content-Type') && !isFormData) {
      headers.set('Content-Type', 'application/json');
    }

    const method = (options.method || 'GET').toUpperCase();
    const publicAuthRoute = /^\/auth\/(?:otp\/send|otp\/verify|refresh|admin\/login|revoke)(?:\/|$)/.test(endpoint);
    const storedAccessToken = publicAuthRoute ? null : await this.getAccessToken();
    const preflightRefreshAttempted = !publicAuthRoute && (!storedAccessToken || this.isAccessTokenNearExpiry(storedAccessToken));
    const token = publicAuthRoute ? null : await this.getValidAccessToken();
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }

    try {
      const response = await fetch(url, { ...options, headers });
      let data: ApiResponse<T> | null = null;
      try { data = await response.json() as ApiResponse<T>; } catch { /* Gateway responses may not be JSON. */ }
      if (response.ok && token && data?.success) {
        void customerTokens.completeMigrationAfterAuthentication().catch(() => {
          window.dispatchEvent(new CustomEvent('aslikaata:auth-storage-error', {
            detail: { message: 'Your existing session is valid, but secure storage could not be updated on this device.' },
          }));
        });
      }
      // A reachable backend can return 503 when its OTP delivery provider fails.
      // Keep that actionable error on the login form instead of declaring an outage.
      const isOtpDeliveryFailure = response.status === 503 && data?.success === false &&
        typeof data.error === 'object' && data.error?.details?.code === 'OTP_SMS_FAILED';

      // Handle 502, 503, 504 server down / maintenance errors
      if (!isLocationRequest && !isOtpDeliveryFailure && response.status >= 502 && response.status <= 504) {
        this.notifyStatus(true, `HTTP ${response.status}: Gateway or Service Maintenance`);
      } else if (this.isServerDown && (response.status < 500 || isOtpDeliveryFailure)) {
        this.notifyStatus(false);
      }

      // Handle 401 Unauthorized with token refresh rotation
      if (response.status === 401 && !isRetry && !publicAuthRoute && !preflightRefreshAttempted) {
        const newToken = await this.refreshAccessToken(token || undefined);
        const canSafelyReplay = ['GET', 'HEAD', 'OPTIONS'].includes(method) || headers.has('Idempotency-Key');
        if (newToken && canSafelyReplay) {
          headers.set('Authorization', `Bearer ${newToken}`);
          return this.request<T>(endpoint, { ...options, headers }, true);
        }
      }

      if (data) {
        if (!response.ok && data.success) data.success = false;
        data.status = response.status;
        if (response.ok && data.success && /^(POST|PUT|PATCH|DELETE)$/i.test(options.method || 'GET') &&
            /^\/customer\/addresses(?:\/|$)/.test(endpoint) && typeof window !== 'undefined') {
          window.dispatchEvent(new Event('aslikaata:addresses-changed'));
        }
        return data;
      } else {
        return {
          success: false,
          data: null as T,
          error: { message: `HTTP ${response.status}` },
          timestamp: new Date().toISOString(),
          status: response.status,
        };
      }
    } catch (err: any) {
      const errorMsg = err.message || 'Network request failed';
      // Flag server downtime on connection refusals or network failures
      if (!isLocationRequest && (
        errorMsg.includes('Failed to fetch') ||
        errorMsg.includes('NetworkError') ||
        errorMsg.includes('fetch failed') ||
        errorMsg.includes('Network request failed')
      )) {
        this.notifyStatus(true, errorMsg);
      }

      return {
        success: false,
        data: null as any,
        error: { message: errorMsg },
        timestamp: new Date().toISOString(),
      };
    }
  }

  public get<T = any>(endpoint: string, headers?: HeadersInit, signal?: AbortSignal) {
    return this.request<T>(endpoint, { method: 'GET', headers, signal });
  }

  public async getBlob(endpoint: string, isRetry = false): Promise<Blob | null> {
    if (this.preview) return null;
    const url = `${getApiBaseUrl()}${endpoint}`;
    const headers = new Headers();
    const token = await this.getValidAccessToken();
    if (token) headers.set('Authorization', `Bearer ${token}`);
    try {
      const response = await fetch(url, { method: 'GET', headers, cache: 'no-store' });
      if (response.status === 401 && !isRetry) {
        const newToken = await this.refreshAccessToken(token || undefined);
        if (newToken) return this.getBlob(endpoint, true);
      }
      return response.ok ? await response.blob() : null;
    } catch {
      return null;
    }
  }

  public async revokeSession(): Promise<void> {
    const refreshToken = await this.getRefreshToken();
    if (!refreshToken) {
      await this.clearTokens();
      return;
    }
    const clearing = customerTokens.clear();
    localStorage.removeItem('aslikaata_customer_profile');
    await clearing.catch(() => {
      window.dispatchEvent(new CustomEvent('aslikaata:auth-storage-error', {
        detail: { message: 'This device could not clear its secure session data. Close the app and sign in again before continuing.' },
      }));
    });
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 3000);
    try {
      await fetch(`${getApiBaseUrl()}/auth/revoke`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
        signal: controller.signal,
      });
    } catch {
      // Tokens were cleared locally first; a later sign-in can finish server revocation if needed.
    } finally {
      window.clearTimeout(timeout);
    }
  }

  public post<T = any>(endpoint: string, body?: any, headers?: HeadersInit) {
    return this.request<T>(endpoint, {
      method: 'POST',
      body: body instanceof FormData ? body : JSON.stringify(body),
      headers,
    });
  }

  public put<T = any>(endpoint: string, body?: any, headers?: HeadersInit) {
    return this.request<T>(endpoint, {
      method: 'PUT',
      body: body instanceof FormData ? body : JSON.stringify(body),
      headers,
    });
  }

  public patch<T = any>(endpoint: string, body?: any, headers?: HeadersInit) {
    return this.request<T>(endpoint, {
      method: 'PATCH',
      body: body instanceof FormData ? body : JSON.stringify(body),
      headers,
    });
  }

  public delete<T = any>(endpoint: string, headers?: HeadersInit) {
    return this.request<T>(endpoint, { method: 'DELETE', headers });
  }

  public getMe<T = any>() { return this.get<T>('/auth/me'); }
  public getProfile<T = any>() { return this.get<T>('/customer/profile'); }
  public getAvailability<T = any>(addressId: string, weightRangeId: string) {
    return this.get<T>(`/availability?addressId=${encodeURIComponent(addressId)}&weightRangeId=${encodeURIComponent(weightRangeId)}`);
  }
  /** GPS -> area / city / state / PIN. Public, so it works during onboarding before login. */
  public reverseGeocode<T = any>(latitude: number, longitude: number) {
    return this.get<T>(`/geo/reverse?lat=${latitude}&lng=${longitude}`);
  }
  public googleReverseGeocode<T>(latitude: number, longitude: number) {
    return this.get<T>(`/geo/google-reverse?lat=${latitude}&lng=${longitude}`);
  }
  /** Photo upload settings (and whether the server has photo storage set up). */
  public getUploadConfig<T = any>() { return this.get<T>('/uploads/config'); }
  /** Tile server settings for the map, decided by the backend .env. */
  public getMapConfig<T = any>() { return this.get<T>('/geo/map-config'); }
  public getSearchConfig<T = any>() { return this.get<T>('/geo/search-config'); }
  /** Named places around a GPS point (temples, schools, banks...) to offer as the pickup landmark. */
  public nearbyLandmarks<T = any>(latitude: number, longitude: number) {
    return this.get<T>(`/geo/nearby?lat=${latitude}&lng=${longitude}`);
  }
  /** Address search ("benz circle", "520010"): places with coordinates, biased to the service area. */
  public searchPlaces<T = any>(query: string, sessionToken?: string, bias?: { latitude: number; longitude: number }) {
    const params = new URLSearchParams({ q: query });
    if (sessionToken) params.set('sessionToken', sessionToken);
    if (bias) { params.set('lat', String(bias.latitude)); params.set('lng', String(bias.longitude)); }
    return this.get<T>(`/geo/search?${params}`);
  }
  public placeDetails<T = any>(placeId: string, sessionToken: string) {
    return this.get<T>(`/geo/place-details?${new URLSearchParams({ placeId, sessionToken })}`);
  }
  /** Saves the customer's latest location on their profile. */
  public saveMyLocation<T = any>(body: Record<string, unknown>) { return this.put<T>('/customer/location', body); }
  public getQr<T = any>(id: string) { return this.get<T>(`/customer/pickups/${id}/qr`); }
  /** The completion code the picker asks for at the end (shown in the app, not sent by SMS). */
  public getClosingCode<T = any>(id: string, customerAcknowledged: boolean) { return this.post<T>(`/customer/pickups/${id}/closing-code`, { customerAcknowledged }); }
  public getSummary<T = any>(id: string) { return this.get<T>(`/customer/pickups/${id}/summary`); }
  public approveSummary<T = any>(id: string, summaryHash: string) {
    return this.post<T>(`/customer/pickups/${id}/approve`, { summaryHash });
  }
  /** Issues a brand-new completion code; the previous one stops working. */
  public resendClosingOtp<T = any>(id: string, customerAcknowledged: boolean) {
    return this.post<T>(`/customer/pickups/${id}/resend-closing-otp`, { customerAcknowledged });
  }
  public getDonationRecipients<T = any>() { return this.get<T>('/catalog/donation-recipients'); }
}

export const apiClient = new ApiClient();
