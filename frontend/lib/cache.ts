// ============================================================
// DRAPEVA — Client TTL & Tag-Invalidation Cache
// Caches rarely-changing data (settings, menus, categories,
// collections, banners, product lists) with single-flight
// deduplication and automatic invalidation on edits.
// ============================================================

const STORAGE_PREFIX = "drapeva:cache:v1:";
const MAX_MEMORY_ENTRIES = 250;

interface CacheRecord<T> {
  value: T;
  expiresAt: number;
}

const memoryCache = new Map<string, CacheRecord<unknown>>();
const inflightRequests = new Map<string, Promise<unknown>>();

function pruneMemoryCache() {
  const now = Date.now();
  for (const [key, entry] of memoryCache.entries()) {
    if (now > entry.expiresAt) {
      memoryCache.delete(key);
    }
  }
  while (memoryCache.size >= MAX_MEMORY_ENTRIES) {
    const oldestKey = memoryCache.keys().next().value;
    if (!oldestKey) break;
    memoryCache.delete(oldestKey);
  }
}

function readPersisted<T>(key: string): CacheRecord<T> | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_PREFIX + key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CacheRecord<T>;
    if (!parsed || typeof parsed.expiresAt !== "number" || Date.now() > parsed.expiresAt) {
      window.localStorage.removeItem(STORAGE_PREFIX + key);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function writePersisted<T>(key: string, record: CacheRecord<T>) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(record));
  } catch {
    // Ignore quota or private browsing storage errors
  }
}

function deletePersistedByPrefix(prefix: string) {
  if (typeof window === "undefined") return;
  try {
    const targetPrefix = STORAGE_PREFIX + prefix;
    const toRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith(targetPrefix)) {
        toRemove.push(k);
      }
    }
    for (const k of toRemove) {
      window.localStorage.removeItem(k);
    }
  } catch {
    // Ignore storage errors
  }
}

export function getCachedValue<T>(key: string, persist = false): T | null {
  const mem = memoryCache.get(key) as CacheRecord<T> | undefined;
  if (mem) {
    if (Date.now() <= mem.expiresAt) {
      return mem.value;
    }
    memoryCache.delete(key);
  }

  if (persist) {
    const stored = readPersisted<T>(key);
    if (stored) {
      memoryCache.set(key, stored);
      return stored.value;
    }
  }

  return null;
}

export function setCachedValue<T>(
  key: string,
  value: T,
  ttlMs: number = 30 * 60 * 1000,
  persist = false,
): void {
  pruneMemoryCache();
  const record: CacheRecord<T> = {
    value,
    expiresAt: Date.now() + ttlMs,
  };
  memoryCache.set(key, record);
  if (persist) {
    writePersisted(key, record);
  }
}

export async function cachedFetch<T>(
  key: string,
  fetcher: () => Promise<T>,
  options: { ttlMs?: number; persist?: boolean; force?: boolean } = {},
): Promise<T> {
  const { ttlMs = 30 * 60 * 1000, persist = false, force = false } = options;

  if (!force) {
    const hit = getCachedValue<T>(key, persist);
    if (hit !== null) {
      return hit;
    }
  }

  const inflight = inflightRequests.get(key) as Promise<T> | undefined;
  if (inflight) {
    return inflight;
  }

  const promise = fetcher()
    .then((data) => {
      setCachedValue(key, data, ttlMs, persist);
      return data;
    })
    .finally(() => {
      inflightRequests.delete(key);
    });

  inflightRequests.set(key, promise);
  return promise;
}

export function invalidateCache(keyOrPrefix: string): void {
  for (const key of Array.from(memoryCache.keys())) {
    if (key === keyOrPrefix || key.startsWith(keyOrPrefix)) {
      memoryCache.delete(key);
    }
  }
  for (const key of Array.from(inflightRequests.keys())) {
    if (key === keyOrPrefix || key.startsWith(keyOrPrefix)) {
      inflightRequests.delete(key);
    }
  }
  deletePersistedByPrefix(keyOrPrefix);
}

export function clearAllCache(): void {
  memoryCache.clear();
  inflightRequests.clear();
  deletePersistedByPrefix("");
}
