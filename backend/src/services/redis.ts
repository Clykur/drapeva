import { createClient } from "redis";
import { logger } from "../utils/logger.js";

const redisUrl = process.env.REDIS_URL || "redis://localhost:6379";
let client: ReturnType<typeof createClient> | null = null;
let isConnected = false;
let hasWarnedError = false;

if (!redisUrl.includes("mock")) {
  client = createClient({
    url: redisUrl,
    socket: {
      connectTimeout: 5000,
      reconnectStrategy: (retries) => {
        if (retries > 5) return false;
        return Math.min(retries * 500, 3000);
      },
    },
  });
  client.on("error", (err: Error) => {
    if (!hasWarnedError) {
      logger.warn("Redis client warning, caching disabled", { message: err.message });
      hasWarnedError = true;
    }
    isConnected = false;
  });
  client
    .connect()
    .then(() => {
      logger.info("Connected to Redis cache");
      isConnected = true;
      hasWarnedError = false;
    })
    .catch((err: Error) => {
      if (!hasWarnedError) {
        logger.warn("Failed to connect to Redis — falling back to bounded memory cache", {
          message: err.message,
        });
        hasWarnedError = true;
      }
      isConnected = false;
    });
}

interface CacheEntry {
  value: unknown;
  expiresAt: number;
}
const MAX_MEMORY_CACHE_ENTRIES = 1000;
const memoryCache = new Map<string, CacheEntry>();

function pruneMemoryCache() {
  const now = Date.now();
  for (const [key, entry] of memoryCache.entries()) {
    if (now > entry.expiresAt) {
      memoryCache.delete(key);
    }
  }
  while (memoryCache.size >= MAX_MEMORY_CACHE_ENTRIES) {
    const oldestKey = memoryCache.keys().next().value;
    if (!oldestKey) break;
    memoryCache.delete(oldestKey);
  }
}

export class CacheService {
  static async get<T>(key: string): Promise<T | null> {
    if (isConnected && client) {
      try {
        const data = await client.get(key);
        return data ? (JSON.parse(data) as T) : null;
      } catch {
        // fall through to memory cache
      }
    }
    const entry = memoryCache.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      memoryCache.delete(key);
      return null;
    }
    return entry.value as T;
  }

  static async set(key: string, value: unknown, ttlSeconds: number = 3600): Promise<void> {
    if (isConnected && client) {
      try {
        await client.setEx(key, ttlSeconds, JSON.stringify(value));
        return;
      } catch {
        // fall through to memory cache
      }
    }
    pruneMemoryCache();
    memoryCache.set(key, {
      value,
      expiresAt: Date.now() + ttlSeconds * 1000,
    });
  }

  static async del(key: string): Promise<void> {
    if (isConnected && client) {
      try {
        await client.del(key);
        return;
      } catch {
        // fall through to memory cache
      }
    }
    memoryCache.delete(key);
  }

  static async clearPattern(pattern: string): Promise<void> {
    if (isConnected && client) {
      try {
        const keys = await client.keys(pattern);
        if (keys.length > 0) {
          await client.del(keys);
        }
        return;
      } catch {
        // fall through to memory cache
      }
    }
    const regexPattern = new RegExp("^" + pattern.replace(/\*/g, ".*") + "$");
    for (const key of memoryCache.keys()) {
      if (regexPattern.test(key)) {
        memoryCache.delete(key);
      }
    }
  }
}

export function getRedisStatus() {
  return { isConnected, initialized: !!client, memoryEntries: memoryCache.size };
}
