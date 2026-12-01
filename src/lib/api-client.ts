/**
 * ASLI KAATA API Client
 * Configured with automatic JWT Bearer injection, 401 refresh token rotation,
 * and real-time backend server health & downtime detection.
 */

const LOCAL_API_URL = 'http://localhost:4000/api/v1';
const LOCAL_SOCKET_URL = 'http://localhost:4000';
const PRODUCTION_API_URL = 'https://api.aslikaata.in/api/v1';

function normalizeApiBaseUrl(value: string): string {
  const base = value.trim().replace(/\/+$/, '').replace(/(?:\/api\/v1)+$/i, '');
  return `${base}/api/v1`;
}

const CONFIGURED_API_URL = normalizeApiBaseUrl(
  process.env.NEXT_PUBLIC_API_URL ||
    (process.env.NODE_ENV === 'development' ? LOCAL_API_URL : PRODUCTION_API_URL),
);
type CapacitorWindow = Window & { Capacitor?: { isNativePlatform?: () => boolean } };
const isNativeCapacitorApp = () => {
  if (typeof window === 'undefined') return false;
  const capacitor = (window as CapacitorWindow).Capacitor;
  return capacitor?.isNativePlatform?.() ?? window.location?.protocol === 'capacitor:';
};
const getApiBaseUrl = () => {
  if (
    process.env.NODE_ENV === 'development' &&
    typeof window !== 'undefined' &&
    !isNativeCapacitorApp() &&
    ['localhost', '127.0.0.1', '::1'].includes(window.location?.hostname || '')
  ) {
    return LOCAL_API_URL;
  }
  return CONFIGURED_API_URL;
};

export const getSocketBaseUrl = () => {
  if (
    process.env.NODE_ENV === 'development' &&
    typeof window !== 'undefined' &&
    !isNativeCapacitorApp() &&
    ['localhost', '127.0.0.1', '::1'].includes(window.location?.hostname || '')
  ) {
    return LOCAL_SOCKET_URL;
  }
  const configuredSocketUrl = process.env.NEXT_PUBLIC_SOCKET_URL?.trim();
  return (configuredSocketUrl || getApiBaseUrl()).replace(/(?:\/api\/v1)?\/?$/i, '');
};

export interface ApiResponse<T = any> {
  success: boolean;
  data: T;
  error?: { message?: string | string[]; details?: { code?: string } | null } | string | null;
  timestamp: string;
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

  private getAccessToken(): string | null {
    if (typeof window === 'undefined') return null;
    return localStorage.getItem('aslikaata_customer_access_token');
  }

  private getRefreshToken(): string | null {
    if (typeof window === 'undefined') return null;
    return localStorage.getItem('aslikaata_customer_refresh_token');
  }

  private setTokens(accessToken: string, refreshToken?: string) {
    if (typeof window === 'undefined') return;
    localStorage.setItem('aslikaata_customer_access_token', accessToken);
    if (refreshToken) {
      localStorage.setItem('aslikaata_customer_refresh_token', refreshToken);
    }
  }

  public clearTokens() {
    if (this.preview) return;
    if (typeof window === 'undefined') return;
    localStorage.removeItem('aslikaata_customer_access_token');
    localStorage.removeItem('aslikaata_customer_refresh_token');
    localStorage.removeItem('aslikaata_customer_profile');
  }

  private async refreshAccessToken(): Promise<string | null> {
    const refreshToken = this.getRefreshToken();
    if (!refreshToken) return null;

    try {
        const res = await fetch(`${getApiBaseUrl()}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });

      if (!res.ok) {
        this.clearTokens();
        return null;
      }

      const json: ApiResponse<{ accessToken: string; refreshToken?: string }> = await res.json();
      if (json.success && json.data.accessToken) {
        this.setTokens(json.data.accessToken, json.data.refreshToken);
        return json.data.accessToken;
      }
    } catch {
      this.clearTokens();
    }
    return null;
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
    if (!headers.has('Content-Type') && !(options.body instanceof FormData)) {
      headers.set('Content-Type', 'application/json');
    }

    const token = this.getAccessToken();
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }

    try {
      const response = await fetch(url, { ...options, headers });
      let data: ApiResponse<T> | null = null;
      try { data = await response.json() as ApiResponse<T>; } catch { /* Gateway responses may not be JSON. */ }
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
      if (response.status === 401 && !isRetry) {
        const newToken = await this.refreshAccessToken();
        if (newToken) {
          headers.set('Authorization', `Bearer ${newToken}`);
          return this.request<T>(endpoint, { ...options, headers }, true);
        }
      } else if (response.status === 401) {
        this.clearTokens();
      }

      if (data) {
        if (!response.ok && data.success) data.success = false;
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

  public get<T = any>(endpoint: string, headers?: HeadersInit) {
    return this.request<T>(endpoint, { method: 'GET', headers });
  }

  public async getBlob(endpoint: string, isRetry = false): Promise<Blob | null> {
    if (this.preview) return null;
    const url = `${getApiBaseUrl()}${endpoint}`;
    const headers = new Headers();
    const token = this.getAccessToken();
    if (token) headers.set('Authorization', `Bearer ${token}`);
    try {
      const response = await fetch(url, { method: 'GET', headers, cache: 'no-store' });
      if (response.status === 401 && !isRetry) {
        const newToken = await this.refreshAccessToken();
        if (newToken) return this.getBlob(endpoint, true);
      }
      return response.ok ? await response.blob() : null;
    } catch {
      return null;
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
