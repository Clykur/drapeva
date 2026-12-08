// ============================================================
// DRAPEVA — Centralized Auth State & Session Initialization
// In-memory only: zero tokens or sensitive session data in localStorage/sessionStorage.
// Session truth is restored from server-managed HttpOnly cookies via /api/auth/session.
// ============================================================

import { create } from "zustand";
import type { Profile } from "./types";
import { fetchWithTimeout, isTransientError } from "./fetch-with-timeout";
import { logger } from "./logger";
import {
  broadcastAuthEvent,
  clearMemorySession,
  getAuthMutationHeaders,
  getMemoryTokenExpiry,
  getValidAccessToken,
  initCrossTabAuthSync,
  markSessionUnknown,
  setMemorySession,
  subscribeSessionSync,
} from "./auth/token-manager";

export type AuthStatus = "initializing" | "authenticated" | "unauthenticated" | "error";

type AuthState = {
  user: Profile | null;
  status: AuthStatus;
  loading: boolean;
  initialized: boolean;
  error: string | null;
  isLoggingOut: boolean;
  setUser: (user: Profile | null) => void;
  setAuthenticatedSession: (user: Profile, accessToken: string, expiresAt?: number) => void;
  initSession: (force?: boolean) => Promise<void>;
  retrySession: () => Promise<void>;
  logout: () => Promise<void>;
  isAuthenticated: () => boolean;
  isAdmin: () => boolean;
};

// Remove any legacy insecure localStorage keys from previous versions
function purgeLegacyAuthStorage() {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem("drapeva-auth");
  } catch {
    // ignore storage access issues
  }
}

export const useAuth = create<AuthState>()((set, get) => ({
  user: null,
  status: "initializing",
  loading: true,
  initialized: false,
  error: null,
  isLoggingOut: false,

  setUser: (user) =>
    set({
      user,
      status: user ? "authenticated" : "unauthenticated",
      loading: false,
      initialized: true,
      error: null,
    }),

  setAuthenticatedSession: (user, accessToken, expiresAt) => {
    setMemorySession(accessToken, expiresAt);
    set({
      user,
      status: "authenticated",
      loading: false,
      initialized: true,
      error: null,
    });
    broadcastAuthEvent("LOGIN");
    // Sync cart & wishlist once after sign-in
    void import("./store")
      .then(({ useShop }) => useShop.getState().syncWithDatabase())
      .catch((err) => {
        logger.warn("Shop sync after sign-in failed", { category: "RUNTIME_ERROR", error: err });
      });
  },

  initSession: async (force = false) => {
    await runSessionInitialization(force);
  },

  retrySession: async () => {
    await runSessionInitialization(true);
  },

  logout: async () => {
    set({ isLoggingOut: true });
    try {
      await fetchWithTimeout("/api/auth/logout", {
        method: "POST",
        credentials: "include",
        headers: getAuthMutationHeaders(),
        timeoutMs: 8000,
      }).catch((err) => {
        logger.warn("Server logout request failed; clearing local state", {
          category: "AUTH_FAILURE",
          error: err,
        });
      });
    } finally {
      clearMemorySession();
      purgeLegacyAuthStorage();
      set({
        user: null,
        status: "unauthenticated",
        loading: false,
        initialized: true,
        error: null,
      });

      broadcastAuthEvent("LOGOUT");
      _syncedForUserId = null;

      try {
        const [{ useShop }, { useAddressesStore }, { useCheckoutStore }] = await Promise.all([
          import("./store"),
          import("./addresses-store"),
          import("./checkout-store"),
        ]);
        useShop.getState().clearLocalState();
        useAddressesStore.getState().clearAddresses();
        useCheckoutStore.getState().resetCheckout();
      } catch (err) {
        logger.warn("Failed clearing client stores on logout", {
          category: "RUNTIME_ERROR",
          error: err,
        });
      }

      setTimeout(() => set({ isLoggingOut: false }), 1500);
    }
  },

  isAuthenticated: () => get().status === "authenticated" && !!get().user,
  isAdmin: () => get().user?.role === "admin",
}));

export type UserProfile = Profile;

let _inflightInit: Promise<void> | null = null;
let _listenersBound = false;
let _syncedForUserId: string | null = null;
let _lastVisibilityCheckAt = 0;

async function runSessionInitialization(force = false): Promise<void> {
  if (typeof window === "undefined") return;

  const state = useAuth.getState();
  if (!force && state.initialized && state.status !== "error") {
    return;
  }

  if (_inflightInit) {
    return _inflightInit;
  }

  purgeLegacyAuthStorage();

  if (force || state.status === "error") {
    useAuth.setState({ loading: true, status: "initializing", error: null });
  }

  _inflightInit = (async () => {
    try {
      const res = await fetchWithTimeout("/api/auth/session", {
        method: "GET",
        credentials: "include",
        cache: "no-store",
        timeoutMs: 10000,
      });

      if (!res.ok) {
        const errPayload = await res.json().catch(() => ({}));
        const msg =
          errPayload?.error ||
          "Unable to verify your session right now. Please check your connection and retry.";
        logger.warn("Session initialization returned non-OK status", {
          category: res.status >= 500 ? "DB_CONNECTIVITY_FAILED" : "AUTH_FAILURE",
          statusCode: res.status,
        });
        useAuth.setState({
          user: null,
          status: "error",
          loading: false,
          initialized: true,
          error: msg,
        });
        return;
      }

      const data = (await res.json()) as {
        authenticated: boolean;
        user: Profile | null;
        accessToken?: string;
        expiresAt?: number;
        code?: string;
      };

      if (data.authenticated && data.user && data.accessToken) {
        setMemorySession(data.accessToken, data.expiresAt);
        useAuth.setState({
          user: data.user,
          status: "authenticated",
          loading: false,
          initialized: true,
          error: null,
        });

        if (_syncedForUserId !== data.user.id) {
          _syncedForUserId = data.user.id;
          void import("./store")
            .then(({ useShop }) => useShop.getState().syncWithDatabase())
            .catch((err) => {
              logger.warn("Initial shop DB sync warning", {
                category: "RUNTIME_ERROR",
                error: err,
              });
            });
        }
      } else {
        clearMemorySession();
        _syncedForUserId = null;
        useAuth.setState({
          user: null,
          status: "unauthenticated",
          loading: false,
          initialized: true,
          error: null,
        });
      }
    } catch (err) {
      const transient = isTransientError(err);
      logger.error("Session initialization failed", {
        category: transient ? "API_TIMEOUT" : "AUTH_FAILURE",
        error: err,
      });
      useAuth.setState({
        user: null,
        status: "error",
        loading: false,
        initialized: true,
        error: transient
          ? "Connection timed out while restoring your session. Please retry."
          : "Unable to restore your session. Please retry or sign in again.",
      });
    } finally {
      _inflightInit = null;
    }
  })();

  return _inflightInit;
}

/**
 * Call once at app root (providers.tsx).
 * Performs single-flight session restoration, cross-tab sync, and wake/reconnect recovery.
 */
export function initAuthListener() {
  if (typeof window === "undefined") return;

  if (!_listenersBound) {
    _listenersBound = true;
    initCrossTabAuthSync();

    subscribeSessionSync((event) => {
      if (event.type === "LOGOUT" || event.type === "SESSION_EXPIRED") {
        _syncedForUserId = null;
        useAuth.setState({
          user: null,
          status: "unauthenticated",
          loading: false,
          initialized: true,
          error: null,
        });
        void import("./store").then(({ useShop }) => useShop.getState().clearLocalState());
        void import("./addresses-store").then(({ useAddressesStore }) =>
          useAddressesStore.getState().clearAddresses(),
        );
      } else if (event.type === "LOGIN") {
        markSessionUnknown();
        void runSessionInitialization(true);
      } else if (event.type === "REFRESHED" && event.user) {
        useAuth.setState({
          user: event.user,
          status: "authenticated",
          loading: false,
          initialized: true,
          error: null,
        });
      }
    });

    // Recover gracefully when user returns to an idle tab (after hours/days) or reconnects
    const handleResume = () => {
      const now = Date.now();
      if (now - _lastVisibilityCheckAt < 10_000) return;
      _lastVisibilityCheckAt = now;

      const current = useAuth.getState();
      if (current.status === "error") {
        void runSessionInitialization(true);
        return;
      }

      if (current.status === "authenticated") {
        const expiresAt = getMemoryTokenExpiry();
        if (!expiresAt || now >= expiresAt - 120_000) {
          void getValidAccessToken(true);
        }
      }
    };

    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") {
        handleResume();
      }
    });

    window.addEventListener("online", () => {
      handleResume();
    });
  }

  void runSessionInitialization(false);
}
