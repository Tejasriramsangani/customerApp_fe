import { Capacitor } from '@capacitor/core';
import { SecureStorage } from '@aparajita/capacitor-secure-storage';

export interface SessionTokens {
  accessToken: string | null;
  refreshToken: string | null;
}

interface SecureStorageAdapter {
  setKeyPrefix(prefix: string): Promise<void>;
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

interface WebStorageAdapter {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

interface SessionTokenStoreOptions {
  accessKey: string;
  refreshKey: string;
  securePrefix: string;
  secureKey?: string;
  isNative?: () => boolean;
  secureStorage?: SecureStorageAdapter;
  webStorage?: WebStorageAdapter;
}

function parseSessionTokens(value: string | null): SessionTokens | null {
  if (!value) return null;
  try {
    const parsed = JSON.parse(value) as Partial<SessionTokens>;
    if ((parsed.accessToken == null || typeof parsed.accessToken === 'string') &&
        (parsed.refreshToken == null || typeof parsed.refreshToken === 'string') &&
        (parsed.accessToken || parsed.refreshToken)) {
      return {
        accessToken: parsed.accessToken || null,
        refreshToken: parsed.refreshToken || null,
      };
    }
  } catch {
    return null;
  }
  return null;
}

/** Native builds keep tokens in Keychain/Android Keystore-backed storage. */
export class SessionTokenStore {
  private readonly secureKey: string;
  private readonly webStorage?: WebStorageAdapter;
  private readonly secureStorage: SecureStorageAdapter;
  private readonly isNative: () => boolean;
  private readonly webKey: string;
  private cached: SessionTokens | null | undefined;
  private legacyMigrationPending = false;
  private loadPromise: Promise<SessionTokens | null> | null = null;
  private mutationPromise: Promise<void> = Promise.resolve();
  private mutationVersion = 0;

  constructor(private readonly options: SessionTokenStoreOptions) {
    this.secureKey = options.secureKey || 'session_tokens';
    this.webKey = `${options.securePrefix}${this.secureKey}`;
    this.webStorage = options.webStorage || (typeof window !== 'undefined' ? window.localStorage : undefined);
    this.secureStorage = options.secureStorage || SecureStorage;
    this.isNative = options.isNative || (() => Capacitor.isNativePlatform());
  }

  private async load(): Promise<SessionTokens | null> {
    if (typeof window === 'undefined') return null;
    const native = this.isNative();
    if (native && this.cached !== undefined) return this.cached;
    if (this.loadPromise) return this.loadPromise;

    this.loadPromise = (async () => {
      if (native) {
        // Native secure storage failures are surfaced; token reads never fall back to plaintext.
        await this.secureStorage.setKeyPrefix(this.options.securePrefix);
        const stored = await this.secureStorage.getItem(this.secureKey);
        if (stored !== null) {
          const tokens = parseSessionTokens(stored);
          if (tokens) {
            this.cached = tokens;
            this.legacyMigrationPending = false;
            this.removeLegacyTokens();
            return tokens;
          }
          await this.secureStorage.removeItem(this.secureKey);
        }

        // Keep prior plaintext state until an authenticated API response confirms this
        // session. The caller then commits it through completeMigrationAfterAuthentication.
        const migrated = parseSessionTokens(JSON.stringify({
          accessToken: this.webStorage?.getItem(this.options.accessKey) || null,
          refreshToken: this.webStorage?.getItem(this.options.refreshKey) || null,
        }));
        if (migrated) {
          this.cached = migrated;
          this.legacyMigrationPending = true;
          return migrated;
        }
        this.cached = null;
        this.legacyMigrationPending = false;
        return null;
      }

      const stored = this.webStorage?.getItem(this.webKey) ?? null;
      const storedTokens = parseSessionTokens(stored);
      if (storedTokens) {
        this.cached = storedTokens;
        this.removeLegacyTokens();
        return storedTokens;
      }

      // Migrate the old two-key browser representation to one atomic record. Keep
      // the legacy pair until the new record has been written successfully.
      const legacy = parseSessionTokens(JSON.stringify({
        accessToken: this.webStorage?.getItem(this.options.accessKey) || null,
        refreshToken: this.webStorage?.getItem(this.options.refreshKey) || null,
      }));
      if (legacy) {
        this.webStorage?.setItem(this.webKey, JSON.stringify(legacy));
        this.removeLegacyTokens();
      } else if (stored !== null) {
        this.webStorage?.removeItem(this.webKey);
      }
      this.cached = legacy;
      return legacy;
    })();

    try {
      return await this.loadPromise;
    } finally {
      this.loadPromise = null;
    }
  }

  private removeLegacyTokens(): void {
    this.webStorage?.removeItem(this.options.accessKey);
    this.webStorage?.removeItem(this.options.refreshKey);
  }

  private async persist(tokens: SessionTokens): Promise<void> {
    if (this.isNative()) {
      await this.secureStorage.setKeyPrefix(this.options.securePrefix);
      if (tokens.accessToken || tokens.refreshToken) {
        const serialized = JSON.stringify(tokens);
        await this.secureStorage.setItem(this.secureKey, serialized);
        if (await this.secureStorage.getItem(this.secureKey) !== serialized) {
          throw new Error('Secure session storage did not verify the saved token pair.');
        }
      } else {
        await this.secureStorage.removeItem(this.secureKey);
      }
      this.removeLegacyTokens();
      this.legacyMigrationPending = false;
      return;
    }

    if (tokens.accessToken || tokens.refreshToken) this.webStorage?.setItem(this.webKey, JSON.stringify(tokens));
    else this.webStorage?.removeItem(this.webKey);
    this.removeLegacyTokens();
  }

  /** Complete a legacy native migration only after a protected backend response succeeds. */
  async completeMigrationAfterAuthentication(): Promise<boolean> {
    if (!this.isNative() || !this.legacyMigrationPending) return true;
    const operation = this.mutationPromise.then(async () => {
      if (!this.legacyMigrationPending) return true;
      const tokens = this.cached;
      if (!tokens || (!tokens.accessToken && !tokens.refreshToken)) return false;
      await this.secureStorage.setKeyPrefix(this.options.securePrefix);
      const serialized = JSON.stringify(tokens);
      await this.secureStorage.setItem(this.secureKey, serialized);
      if (await this.secureStorage.getItem(this.secureKey) !== serialized) {
        throw new Error('Secure session storage did not verify the migrated token pair.');
      }
      this.removeLegacyTokens();
      this.legacyMigrationPending = false;
      return true;
    });
    this.mutationPromise = operation.then(() => undefined, () => undefined);
    return operation;
  }

  async getTokens(): Promise<SessionTokens> {
    return (await this.getSnapshot()).tokens;
  }

  async getSnapshot(): Promise<{ tokens: SessionTokens; version: number }> {
    await this.mutationPromise;
    const tokens = await this.load();
    return {
      tokens: tokens ? { ...tokens } : { accessToken: null, refreshToken: null },
      version: this.mutationVersion,
    };
  }

  async setTokens(accessToken: string, refreshToken?: string): Promise<void> {
    this.mutationVersion += 1;
    const operation = this.mutationPromise.then(async () => {
      const current = await this.load();
      const next = { accessToken, refreshToken: refreshToken || current?.refreshToken || null };
      await this.persist(next);
      this.cached = next;
    });
    this.mutationPromise = operation.catch(() => undefined);
    await operation;
  }

  async setTokensIfUnchanged(
    version: number,
    expectedRefreshToken: string,
    accessToken: string,
    refreshToken: string,
  ): Promise<boolean> {
    let applied = false;
    const operation = this.mutationPromise.then(async () => {
      if (this.mutationVersion !== version) return;
      const current = await this.load();
      if (!current || current.refreshToken !== expectedRefreshToken) return;
      const next = { accessToken, refreshToken };
      await this.persist(next);
      this.cached = next;
      this.mutationVersion += 1;
      applied = true;
    });
    this.mutationPromise = operation.catch(() => undefined);
    await operation;
    return applied;
  }

  async clearIfVersion(version: number, expectedRefreshToken?: string | null): Promise<boolean> {
    if (this.mutationVersion !== version) return false;
    if (expectedRefreshToken !== undefined) {
      const current = await this.load();
      if (this.mutationVersion !== version || (current?.refreshToken ?? null) !== expectedRefreshToken) return false;
    }
    this.mutationVersion += 1;
    const operation = this.mutationPromise.then(async () => {
      if (this.isNative() && typeof window !== 'undefined') {
        await this.secureStorage.setKeyPrefix(this.options.securePrefix);
        await this.secureStorage.removeItem(this.secureKey);
      }
      this.removeLegacyTokens();
      this.webStorage?.removeItem(this.webKey);
      this.cached = null;
      this.legacyMigrationPending = false;
    });
    this.mutationPromise = operation.catch(() => undefined);
    await operation;
    return true;
  }

  async clearIfRefreshToken(expectedRefreshToken: string): Promise<boolean> {
    const snapshot = await this.getSnapshot();
    if (snapshot.tokens.refreshToken !== expectedRefreshToken) return false;
    return this.clearIfVersion(snapshot.version, expectedRefreshToken);
  }

  async clear(): Promise<void> {
    this.mutationVersion += 1;
    const operation = this.mutationPromise.then(async () => {
      try {
        if (typeof window !== 'undefined' && this.isNative()) {
          await this.secureStorage.setKeyPrefix(this.options.securePrefix);
          await this.secureStorage.removeItem(this.secureKey);
        }
      } finally {
        this.removeLegacyTokens();
        this.webStorage?.removeItem(this.webKey);
        this.cached = null;
        this.legacyMigrationPending = false;
      }
    });
    this.mutationPromise = operation.catch(() => undefined);
    await operation;
  }
}
