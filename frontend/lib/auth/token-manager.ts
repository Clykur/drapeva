// ============================================================
// DRAPEVA — In-Memory Access Token Manager & Multi-Tab Sync
// Never stores access tokens or refresh tokens in localStorage/sessionStorage.
// Refresh tokens live exclusively in HttpOnly server-managed cookies.
// ============================================================

import { CSRF_COOKIE_NAME, CSRF_HEADER_NAME } from "./cookies";
import { fetchWithTimeout, isTransientError } from "../fetch-with-timeout";
import { logger } from "../logger";
import type { Profile } from "../types";

export interface RefreshResponsePayload {
  authenticated: boolean;
  user?: Profile | null;
  accessToken?: string;
  expiresAt?: number;
  code?: string;
}

type TokenListener = (token: string | null) => void;
type SessionSyncListener = (event: {
  type: "LOGIN" | "LOGOUT" | "SESSION_EXPIRED" | "REFRESHED";
  user?: Profile | null;
}) => void;

const AUTH_BROADCAST_CHANNEL = "drapeva-auth-sync";
const TOKEN_EXPIRY_BUFFER_MS = 60_000;

let currentAccessToken: string | null = null;
let currentExpiresAt = 0;
let knownStatus: "unknown" | "authenticated" | "unauthenticated" = "unknown";
let inflightRefresh: Promise<string | null> | null = null;

const tokenListeners = new Set<TokenListener>();
const sessionSyncListeners = new Set<SessionSyncListener>();
let broadcastChannel: BroadcastChannel | null = null;

export function getCsrfToken(): string | null {
  if (typeof document === "undefined") return null;
  const cookies = document.cookie ? document.cookie.split(";") : [];
  for (const part of cookies) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    if (part.slice(0, idx).trim() === CSRF_COOKIE_NAME) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return null;
}

export function getAuthMutationHeaders(extra: Record<string, string> = {}): Record<string, string> {
  const csrf = getCsrfToken();
  return {
    "Content-Type": "application/json",
    ...(csrf ? { [CSRF_HEADER_NAME]: csrf } : {}),
    ...extra,
  };
}

export function subscribeTokenChanges(listener: TokenListener): () => void {
  tokenListeners.add(listener);
  return () => tokenListeners.delete(listener);
}

export function subscribeSessionSync(listener: SessionSyncListener): () => void {
  sessionSyncListeners.add(listener);
  return () => sessionSyncListeners.delete(listener);
}

function notifyTokenListeners(token: string | null) {
  tokenListeners.forEach((fn) => {
    try {
      fn(token);
    } catch {
      // ignore listener errors
    }
  });
}

function notifySessionSync(event: Parameters<SessionSyncListener>[0]) {
  sessionSyncListeners.forEach((fn) => {
    try {
      fn(event);
    } catch {
      // ignore listener errors
    }
  });
}

export function setMemorySession(accessToken: string | null, expiresAtMs?: number) {
  currentAccessToken = accessToken;
  currentExpiresAt = accessToken
    ? expiresAtMs && Number.isFinite(expiresAtMs)
      ? expiresAtMs
      : Date.now() + 55 * 60 * 1000
    : 0;
  knownStatus = accessToken ? "authenticated" : "unauthenticated";
  notifyTokenListeners(currentAccessToken);
}

export function clearMemorySession() {
  currentAccessToken = null;
  currentExpiresAt = 0;
  knownStatus = "unauthenticated";
  notifyTokenListeners(null);
}

export function markSessionUnknown() {
  knownStatus = "unknown";
}

export function getMemoryTokenExpiry(): number {
  return currentExpiresAt;
}

export function initCrossTabAuthSync() {
  if (typeof window === "undefined") return;
  if (!broadcastChannel && typeof BroadcastChannel !== "undefined") {
    broadcastChannel = new BroadcastChannel(AUTH_BROADCAST_CHANNEL);
    broadcastChannel.onmessage = (event) => {
      const data = event.data as { type?: string } | undefined;
      if (!data?.type) return;
      if (data.type === "LOGOUT") {
        clearMemorySession();
        notifySessionSync({ type: "LOGOUT", user: null });
      } else if (data.type === "LOGIN") {
        markSessionUnknown();
        notifySessionSync({ type: "LOGIN" });
      }
    };
  }
}

export function broadcastAuthEvent(type: "LOGIN" | "LOGOUT") {
  if (typeof window === "undefined") return;
  try {
    initCrossTabAuthSync();
    broadcastChannel?.postMessage({ type, ts: Date.now() });
  } catch {
    // ignore BroadcastChannel failures on restricted environments
  }
}

/**
 * Single-flight access token getter used by Supabase client and API helpers.
 * Deduplicates concurrent refreshes so rotating refresh tokens never collide.
 */
export async function getValidAccessToken(forceRefresh = false): Promise<string | null> {
  if (typeof window === "undefined") return null;

  if (
    !forceRefresh &&
    currentAccessToken &&
    Date.now() < currentExpiresAt - TOKEN_EXPIRY_BUFFER_MS
  ) {
    return currentAccessToken;
  }

  if (!forceRefresh && knownStatus === "unauthenticated") {
    return null;
  }

  if (inflightRefresh) {
    return inflightRefresh;
  }

  inflightRefresh = (async () => {
    try {
      const res = await fetchWithTimeout("/api/auth/refresh", {
        method: "POST",
        credentials: "include",
        headers: getAuthMutationHeaders(),
        cache: "no-store",
        timeoutMs: 10000,
      });

      if (res.ok) {
        const data = (await res.json()) as RefreshResponsePayload;
        if (data.authenticated && data.accessToken) {
          setMemorySession(data.accessToken, data.expiresAt);
          notifySessionSync({ type: "REFRESHED", user: data.user ?? undefined });
          return data.accessToken;
        }
        clearMemorySession();
        notifySessionSync({ type: "SESSION_EXPIRED", user: null });
        return null;
      }

      if (res.status === 401 || res.status === 403) {
        clearMemorySession();
        notifySessionSync({ type: "SESSION_EXPIRED", user: null });
        logger.info("Session expired during background refresh", {
          category: "SESSION_EXPIRED",
          statusCode: res.status,
        });
        return null;
      }

      // Transient server error (5xx) — preserve in-memory token if still valid
      logger.warn("Token refresh encountered transient server error", {
        category: "TOKEN_REFRESH_FAILED",
        statusCode: res.status,
      });
      return currentAccessToken && Date.now() < currentExpiresAt ? currentAccessToken : null;
    } catch (err) {
      if (isTransientError(err)) {
        logger.warn("Token refresh aborted due to network/timeout", {
          category: "API_TIMEOUT",
          error: err,
        });
      } else {
        logger.error("Unexpected token refresh failure", {
          category: "TOKEN_REFRESH_FAILED",
          error: err,
        });
      }
      return currentAccessToken && Date.now() < currentExpiresAt ? currentAccessToken : null;
    } finally {
      inflightRefresh = null;
    }
  })();

  return inflightRefresh;
}
