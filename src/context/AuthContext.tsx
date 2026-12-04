"use client";

import React, { createContext, useContext, useState, useEffect } from 'react';
import { apiClient } from '../lib/api-client';
import { enablePush, disablePush } from '../lib/push';
import { installSessionActivityTracking } from '../lib/session-activity';

export interface CustomerUser {
  id: string;
  mobile: string;
  fullName?: string;
  roles?: string[];
  status?: string;
  avatarUrl?: string;
  defaultAddressId?: string;
}

interface AuthContextType {
  user: CustomerUser | null;
  accessToken: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  sessionExpiredMessage: string | null;
  login: (accessToken: string, refreshToken: string, user: CustomerUser) => Promise<void>;
  updateUser: (partial: Partial<CustomerUser>) => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children, previewUser }: { children: React.ReactNode; previewUser?: CustomerUser }) {
  const isPreview = !!previewUser && apiClient.isUiPreview();
  const [user, setUser] = useState<CustomerUser | null>(isPreview ? previewUser! : null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [hasRestorableSession, setHasRestorableSession] = useState(false);
  const [sessionExpiredMessage, setSessionExpiredMessage] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(!isPreview);
  const isAuthenticated = !isPreview && !!user && hasRestorableSession;

  useEffect(() => {
    if (isPreview) return;
    let mounted = true;
    const startupWatchdog = window.setTimeout(() => {
      if (!mounted) return;
      setSessionExpiredMessage('Sign-in restoration is taking longer than expected. Check your connection and retry.');
      setIsLoading(false);
    }, 12_000);
    const restoreSession = async () => {
      const storedUser = localStorage.getItem('aslikaata_customer_profile');
      let tokens = await apiClient.getSessionTokens();
      if (!tokens.accessToken && tokens.refreshToken) {
        await apiClient.getValidAccessToken();
        tokens = await apiClient.getSessionTokens();
      }
      if (!tokens.accessToken && !tokens.refreshToken) {
        if (mounted) setIsLoading(false);
        window.clearTimeout(startupWatchdog);
        return;
      }
      const [meRes, profileRes] = await Promise.all([
        apiClient.getMe<any>(),
        apiClient.getProfile<any>(),
      ]);
      if (!meRes.success) {
        const activeTokens = await apiClient.getSessionTokens();
        if ((activeTokens.accessToken || activeTokens.refreshToken) && storedUser) {
          try {
            const cached = JSON.parse(storedUser) as CustomerUser;
            if (typeof cached.id === 'string' && typeof cached.mobile === 'string') {
              setAccessToken(activeTokens.accessToken);
              setHasRestorableSession(true);
              setUser(cached);
            }
          } catch {
            // Keep the session tokens for a later retry; an invalid local profile cannot be restored.
          }
        }
      } else if (mounted) {
        const cached = storedUser ? JSON.parse(storedUser) : {};
        const hydrated: CustomerUser = {
          ...cached,
          id: meRes.data.userId || meRes.data.id,
          mobile: meRes.data.mobile,
          roles: meRes.data.roles,
          status: meRes.data.status,
          fullName: profileRes.success ? profileRes.data?.fullName : cached.fullName,
        };
        localStorage.setItem('aslikaata_customer_profile', JSON.stringify(hydrated));
        const activeTokens = await apiClient.getSessionTokens();
        setAccessToken(activeTokens.accessToken);
        setHasRestorableSession(Boolean(activeTokens.accessToken || activeTokens.refreshToken));
        setUser(hydrated);
      }
      if (mounted) setIsLoading(false);
      window.clearTimeout(startupWatchdog);
    };
    restoreSession().catch(() => {
      window.clearTimeout(startupWatchdog);
      if (mounted) {
        setSessionExpiredMessage('Secure sign-in storage could not be opened. Reopen the app; if this continues, sign in again.');
        setIsLoading(false);
      }
    });
    return () => { mounted = false; window.clearTimeout(startupWatchdog); };
  }, [isPreview]);

  useEffect(() => {
    const onAuthExpired = (event: Event) => {
      setAccessToken(null);
      setHasRestorableSession(false);
      setUser(null);
      const detail = (event as CustomEvent<{ message?: string }>).detail;
      setSessionExpiredMessage(detail?.message || 'Your session expired. Sign in again to continue.');
    };
    const onAccessTokenUpdated = async () => {
      const tokens = await apiClient.getSessionTokens();
      setAccessToken(tokens.accessToken);
      setHasRestorableSession(Boolean(tokens.accessToken || tokens.refreshToken));
    };
    const onAuthStorageError = (event: Event) => {
      const detail = (event as CustomEvent<{ message?: string }>).detail;
      setSessionExpiredMessage(detail?.message || 'Secure sign-in storage could not be updated on this device.');
    };
    const onStorage = async (event: StorageEvent) => {
      if (event.key !== 'aslikaata_customer_auth_session_tokens' && event.key !== 'aslikaata_customer_profile') return;
      const tokens = await apiClient.getSessionTokens();
      if (!tokens.accessToken && !tokens.refreshToken) {
        setAccessToken(null);
        setHasRestorableSession(false);
        setUser(null);
        setSessionExpiredMessage(null);
        return;
      }
      if (event.key === 'aslikaata_customer_auth_session_tokens') {
        window.dispatchEvent(new Event('aslikaata:access-token-updated'));
      }
      setAccessToken(tokens.accessToken);
      setHasRestorableSession(true);
      try {
        const cached = localStorage.getItem('aslikaata_customer_profile');
        if (cached) setUser(JSON.parse(cached) as CustomerUser);
      } catch {
        // The next authenticated profile load will replace an invalid cached display profile.
      }
    };
    window.addEventListener('aslikaata:auth-expired', onAuthExpired);
    window.addEventListener('aslikaata:access-token-updated', onAccessTokenUpdated);
    window.addEventListener('aslikaata:auth-storage-error', onAuthStorageError);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener('aslikaata:auth-expired', onAuthExpired);
      window.removeEventListener('aslikaata:access-token-updated', onAccessTokenUpdated);
      window.removeEventListener('aslikaata:auth-storage-error', onAuthStorageError);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  // Register this phone for push once the user is signed in (restored session or fresh login).
  // No-op in a normal browser.
  const hasAccessToken = Boolean(accessToken);
  useEffect(() => {
    if (!user?.id || !hasAccessToken) return;
    void enablePush((token, platform) => apiClient.post('/devices', { token, platform }));
  }, [user?.id, hasAccessToken]);

  useEffect(() => installSessionActivityTracking(isAuthenticated, async () => {
    const result = await apiClient.post('/auth/activity');
    if (!result.success) throw new Error('Activity update did not complete');
  }), [isAuthenticated]);

  const login = async (newAccessToken: string, newRefreshToken: string, newUser: CustomerUser) => {
    if (isPreview) throw new Error('UI preview does not authenticate customers.');
    await apiClient.setTokens(newAccessToken, newRefreshToken);
    localStorage.setItem('aslikaata_customer_profile', JSON.stringify(newUser));
    setAccessToken(newAccessToken);
    setHasRestorableSession(true);
    setSessionExpiredMessage(null);
    setUser(newUser);
  };

  const updateUser = (partial: Partial<CustomerUser>) => {
    if (!user) return;
    const updated = { ...user, ...partial };
    if (!isPreview) localStorage.setItem('aslikaata_customer_profile', JSON.stringify(updated));
    setUser(updated);
  };

  const logout = async () => {
    if (isPreview) { setUser(null); return; }
    // Must run before clearTokens(): the request needs the access token.
    disablePush((token) => apiClient.request('/devices', { method: 'DELETE', body: JSON.stringify({ token }) }));
    setAccessToken(null);
    setHasRestorableSession(false);
    setUser(null);
    await apiClient.revokeSession();
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        accessToken,
        isAuthenticated,
        isLoading,
        sessionExpiredMessage,
        login,
        updateUser,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
