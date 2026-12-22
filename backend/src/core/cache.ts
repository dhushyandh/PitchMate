export interface CacheStore {
  get(key: string): Promise<string | null>;
  set(key: string, value: string, ttlMs: number): Promise<void>;
  del(key: string): Promise<void>;
  delPrefix?(prefix: string): Promise<void>;
}

interface Entry {
  value: string;
  expiresAt: number;
}

export interface CacheStats {
  hits: number;
  misses: number;
  coalesced: number;
  errors: number;
}

/**
 * Bounded in-memory TTL cache for local development and single-instance Render deployments.
 * Swap with a Redis-backed implementation adhering to CacheStore when scaling horizontally.
 */
export class MemoryCacheStore implements CacheStore {
  private readonly store = new Map<string, Entry>();
  private readonly maxEntries: number;

  constructor(maxEntries = 2000) {
    this.maxEntries = maxEntries;
  }

  async get(key: string): Promise<string | null> {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (entry.expiresAt <= Date.now()) {
      this.store.delete(key);
      return null;
    }
    // Refresh insertion order for basic LRU behavior.
    this.store.delete(key);
    this.store.set(key, entry);
    return entry.value;
  }

  async set(key: string, value: string, ttlMs: number): Promise<void> {
    if (ttlMs <= 0) {
      this.store.delete(key);
      return;
    }
    if (this.store.has(key)) {
      this.store.delete(key);
    } else if (this.store.size >= this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey !== undefined) {
        this.store.delete(oldestKey);
      }
    }
    this.store.set(key, {value, expiresAt: Date.now() + ttlMs});
  }

  async del(key: string): Promise<void> {
    this.store.delete(key);
  }

  async delPrefix(prefix: string): Promise<void> {
    for (const key of this.store.keys()) {
      if (key.startsWith(prefix)) {
        this.store.delete(key);
      }
    }
  }

  size(): number {
    return this.store.size;
  }
}

/**
 * High-level cache helper with single-flight coalescing (stampede protection)
 * and safe fallback when the backing cache store is unavailable.
 */
export class AppCache {
  private readonly store: CacheStore;
  private readonly inflight = new Map<string, Promise<unknown>>();
  private stats: CacheStats = {hits: 0, misses: 0, coalesced: 0, errors: 0};

  constructor(store: CacheStore) {
    this.store = store;
  }

  async getOrSet<T>(key: string, ttlMs: number, loader: () => Promise<T>): Promise<T> {
    try {
      const raw = await this.store.get(key);
      if (raw !== null) {
        this.stats.hits++;
        return JSON.parse(raw) as T;
      }
    } catch {
      this.stats.errors++;
    }

    const existing = this.inflight.get(key);
    if (existing) {
      this.stats.coalesced++;
      return existing as Promise<T>;
    }

    this.stats.misses++;
    const task = Promise.resolve().then(loader)
      .then(async value => {
        try {
          if(this.inflight.get(key)===task) await this.store.set(key, JSON.stringify(value), ttlMs);
        } catch {
          this.stats.errors++;
        }
        return value;
      })
      .finally(() => {
        if(this.inflight.get(key)===task) this.inflight.delete(key);
      });

    this.inflight.set(key, task);
    return task;
  }

  async invalidate(key: string): Promise<void> {
    this.inflight.delete(key);
    try {
      await this.store.del(key);
    } catch {
      this.stats.errors++;
    }
  }

  async invalidatePrefix(prefix: string): Promise<void> {
    try {
      if (this.store.delPrefix) {
        await this.store.delPrefix(prefix);
      }
    } catch {
      this.stats.errors++;
    }
  }

  getStats(): CacheStats {
    return {...this.stats};
  }
}
