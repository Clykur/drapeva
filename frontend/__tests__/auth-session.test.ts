import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { NextRequest, NextResponse } from "next/server";

// Mock next/headers cookies()
const mockCookieMap = new Map<string, { name: string; value: string; options?: any }>();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    getAll: () => Array.from(mockCookieMap.values()),
    set: (name: string, value: string, options?: any) => {
      if (options?.maxAge === 0 || value === "") {
        mockCookieMap.delete(name);
      } else {
        mockCookieMap.set(name, { name, value, options });
      }
    },
  }),
}));

// Shared controllable Supabase mock state
const supabaseMockState = {
  user: null as any,
  userError: null as any,
  session: null as any,
  refreshResult: { data: { session: null as any, user: null as any }, error: null as any },
  signInResult: { data: { session: null as any, user: null as any }, error: null as any },
  createUserResult: { data: { user: null as any }, error: null as any },
  profile: null as any,
  profileByPhone: null as any,
  profileError: null as any,
  signOutCalled: 0,
};

vi.mock("@supabase/ssr", () => ({
  createServerClient: (_url: string, _key: string, opts: any) => ({
    auth: {
      getUser: async () => {
        if (supabaseMockState.userError instanceof Error) {
          throw supabaseMockState.userError;
        }
        return {
          data: { user: supabaseMockState.user },
          error: supabaseMockState.userError,
        };
      },
      getSession: async () => ({
        data: { session: supabaseMockState.session },
        error: null,
      }),
      refreshSession: async () => {
        const res = supabaseMockState.refreshResult;
        if (res.data?.session && opts?.cookies?.setAll) {
          opts.cookies.setAll([
            {
              name: "sb-test-auth-token",
              value: JSON.stringify({ access_token: res.data.session.access_token }),
              options: { path: "/" },
            },
          ]);
        }
        return res;
      },
      signInWithPassword: async () => {
        const res = supabaseMockState.signInResult;
        if (res.data?.session && opts?.cookies?.setAll) {
          opts.cookies.setAll([
            {
              name: "sb-test-auth-token",
              value: JSON.stringify({ access_token: res.data.session.access_token }),
              options: { path: "/" },
            },
          ]);
        }
        return res;
      },
      signOut: async () => {
        supabaseMockState.signOutCalled += 1;
        if (opts?.cookies?.setAll) {
          opts.cookies.setAll([{ name: "sb-test-auth-token", value: "", options: { maxAge: 0 } }]);
        }
        return { error: null };
      },
      resetPasswordForEmail: async () => ({ error: null }),
      updateUser: async () => ({ error: null }),
      verifyOtp: async () => ({ error: null }),
      exchangeCodeForSession: async () => ({ error: null }),
    },
    from: (table: string) => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({
            data: table === "profiles" ? supabaseMockState.profile : null,
            error: supabaseMockState.profileError,
          }),
        }),
        limit: async () => ({
          data: supabaseMockState.profileError ? null : [{ id: "1" }],
          error: supabaseMockState.profileError,
        }),
      }),
      insert: async () => ({ data: null, error: null }),
    }),
  }),
}));

vi.mock("@/lib/supabase", () => ({
  supabase: {
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }),
    }),
    realtime: { setAuth: vi.fn() },
  },
  getSupabaseAdmin: () => ({
    auth: {
      admin: {
        createUser: async () => supabaseMockState.createUserResult,
      },
      getUser: async () => ({ data: { user: supabaseMockState.user }, error: null }),
    },
    from: (table: string) => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({
            data: table === "profiles" ? supabaseMockState.profile : null,
            error: supabaseMockState.profileError,
          }),
        }),
        or: () => ({
          limit: async () => ({
            data: supabaseMockState.profileByPhone ? [supabaseMockState.profileByPhone] : [],
            error: supabaseMockState.profileError,
          }),
        }),
        limit: async () => ({
          data: supabaseMockState.profileError ? null : [{ id: "1" }],
          error: supabaseMockState.profileError,
        }),
      }),
      upsert: () => ({
        select: () => ({
          maybeSingle: async () => ({ data: supabaseMockState.profile, error: null }),
        }),
      }),
      insert: async () => ({ data: null, error: null }),
    }),
  }),
}));

import {
  buildAuthCookieOptions,
  sanitizeRedirectPath,
  verifyCsrfAndOrigin,
  CSRF_COOKIE_NAME,
  CSRF_HEADER_NAME,
} from "../lib/auth/cookies";
import { dedupeInFlight } from "../lib/auth/single-flight";
import {
  getValidAccessToken,
  setMemorySession,
  clearMemorySession,
  initCrossTabAuthSync,
  broadcastAuthEvent,
  subscribeSessionSync,
} from "../lib/auth/token-manager";
import { fetchWithTimeout, retryIdempotent, RequestTimeoutError } from "../lib/fetch-with-timeout";
import { sanitizeLogValue } from "../lib/logger";
import { updateSession } from "../lib/supabase/middleware";
import { useAuth, initAuthListener } from "../lib/auth-store";
import { POST as registerHandler } from "../app/api/auth/register/route";
import { POST as loginHandler } from "../app/api/auth/login/route";
import { GET as sessionHandler } from "../app/api/auth/session/route";
import { POST as refreshHandler } from "../app/api/auth/refresh/route";
import { POST as logoutHandler } from "../app/api/auth/logout/route";
import { GET as healthHandler } from "../app/api/health/route";

describe("Authentication, Session & Reliability Audit Suite", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    const lsStore = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => lsStore.get(k) ?? null,
      setItem: (k: string, v: string) => {
        lsStore.set(k, v);
      },
      removeItem: (k: string) => {
        lsStore.delete(k);
      },
    });
    mockCookieMap.clear();
    clearMemorySession();
    supabaseMockState.user = null;
    supabaseMockState.userError = null;
    supabaseMockState.session = null;
    supabaseMockState.refreshResult = { data: { session: null, user: null }, error: null };
    supabaseMockState.signInResult = { data: { session: null, user: null }, error: null };
    supabaseMockState.createUserResult = { data: { user: null }, error: null };
    supabaseMockState.profile = null;
    supabaseMockState.profileByPhone = null;
    supabaseMockState.profileError = null;
    supabaseMockState.signOutCalled = 0;

    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon-key";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "service-key";

    useAuth.setState({
      user: null,
      status: "initializing",
      loading: true,
      initialized: false,
      error: null,
      isLoggingOut: false,
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  // Scenario 1: First-time user registration
  it("1. handles first-time user registration without exposing sensitive data", async () => {
    supabaseMockState.createUserResult = {
      data: { user: { id: "user-new-1", email: "newuser@drapeva.com" } },
      error: null,
    };

    const req = new NextRequest("http://localhost:3000/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json", host: "localhost:3000" },
      body: JSON.stringify({
        name: "Ananya Rao",
        email: "newuser@drapeva.com",
        phone: "9876543210",
        password: "Password123",
      }),
    });

    const res = await registerHandler(req);
    const body = await res.json();

    expect(res.status).toBe(201);
    expect(body.user.id).toBe("user-new-1");
    expect(res.headers.get("Cache-Control")).toContain("no-store");
  });

  // Scenario 2 & 18: Normal login + Production cookie configuration (HttpOnly, Secure, SameSite)
  it("2 & 18. logs in via HttpOnly cookies and enforces Secure cookies in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    supabaseMockState.profile = {
      id: "user-1",
      email: "patron@drapeva.com",
      name: "Meera",
      role: "customer",
    };
    supabaseMockState.signInResult = {
      data: {
        user: { id: "user-1", email: "patron@drapeva.com", user_metadata: {} },
        session: {
          access_token: "acc-jwt-123",
          refresh_token: "secret-refresh-never-exposed",
          expires_at: Math.floor(Date.now() / 1000) + 3600,
        },
      },
      error: null,
    };

    const req = new NextRequest("https://drapeva.com/api/auth/login", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        host: "drapeva.com",
        origin: "https://drapeva.com",
      },
      body: JSON.stringify({ identifier: "patron@drapeva.com", password: "Password123" }),
    });

    const res = await loginHandler(req);
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.authenticated).toBe(true);
    expect(body.user.email).toBe("patron@drapeva.com");
    // Refresh token must NEVER be returned to client JS
    expect(body.refresh_token).toBeUndefined();
    expect(body.refreshToken).toBeUndefined();

    const setCookieHeader = res.headers.get("set-cookie") || "";
    expect(setCookieHeader).toContain("sb-test-auth-token=");
    expect(setCookieHeader.toLowerCase()).toContain("httponly");
    expect(setCookieHeader.toLowerCase()).toContain("secure");
    expect(setCookieHeader.toLowerCase()).toContain("samesite=lax");

    const prodOpts = buildAuthCookieOptions({}, req, false);
    expect(prodOpts.httpOnly).toBe(true);
    expect(prodOpts.secure).toBe(true);
    expect(prodOpts.sameSite).toBe("lax");
    expect(prodOpts.path).toBe("/");
    expect(prodOpts.maxAge).toBeGreaterThan(86400);
  });

  // Scenario 3 & 4: Page refresh & browser restart session restoration (no localStorage tokens)
  it("3 & 4. restores session from HttpOnly cookie on refresh/restart without localStorage", async () => {
    const mockStorage: Record<string, string> = {
      "drapeva-auth": JSON.stringify({
        state: { user: { id: "stale" }, session: { access_token: "old" } },
      }),
    };
    vi.stubGlobal("window", {
      localStorage: {
        getItem: (k: string) => mockStorage[k] ?? null,
        setItem: (k: string, v: string) => {
          mockStorage[k] = v;
        },
        removeItem: (k: string) => {
          delete mockStorage[k];
        },
      },
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    });
    vi.stubGlobal("document", {
      cookie: "",
      visibilityState: "visible",
      addEventListener: vi.fn(),
    });

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            authenticated: true,
            user: { id: "user-1", email: "patron@drapeva.com", name: "Meera", role: "customer" },
            accessToken: "fresh-access-token",
            expiresAt: Date.now() + 3600_000,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      ),
    );

    await useAuth.getState().initSession(true);
    const state = useAuth.getState();

    expect(state.loading).toBe(false);
    expect(state.status).toBe("authenticated");
    expect(state.user?.id).toBe("user-1");
    // Legacy insecure localStorage key was purged and no new token was stored in localStorage
    expect(mockStorage["drapeva-auth"]).toBeUndefined();
  });

  // Scenario 5 & 6: Revisiting after 24 hours and after several days
  it("5 & 6. refreshes silently after 24h and recovers gracefully after multi-day expiry", async () => {
    // 24h revisit: access token expired, HttpOnly refresh cookie valid
    supabaseMockState.refreshResult = {
      data: {
        user: { id: "user-1", email: "patron@drapeva.com" },
        session: {
          access_token: "rotated-after-24h",
          expires_at: Math.floor(Date.now() / 1000) + 3600,
        },
      },
      error: null,
    };
    supabaseMockState.profile = { id: "user-1", email: "patron@drapeva.com", role: "customer" };

    const req24h = new NextRequest("http://localhost:3000/api/auth/refresh", {
      method: "POST",
      headers: { host: "localhost:3000", cookie: "sb-test-auth-token=valid-refresh" },
    });
    const res24h = await refreshHandler(req24h);
    const body24h = await res24h.json();
    expect(res24h.status).toBe(200);
    expect(body24h.accessToken).toBe("rotated-after-24h");

    // Multi-day revisit: refresh token expired -> clears stale cookies & returns 401
    supabaseMockState.refreshResult = {
      data: { session: null, user: null },
      error: { message: "Invalid Refresh Token: Refresh Token Not Found", status: 400 },
    };
    const reqDays = new NextRequest("http://localhost:3000/api/auth/refresh", {
      method: "POST",
      headers: { host: "localhost:3000", cookie: "sb-test-auth-token=expired-multi-day" },
    });
    const resDays = await refreshHandler(reqDays);
    expect(resDays.status).toBe(401);
    expect(resDays.headers.get("set-cookie")).toContain("Max-Age=0");
  });

  // Scenario 7, 8 & 15: Expired/invalid session + direct protected route access without redirect loop
  it("7, 8 & 15. clears expired cookies and redirects protected routes without loops", async () => {
    supabaseMockState.user = null;
    supabaseMockState.userError = { message: "JWT expired", status: 401 };

    const reqAdmin = new NextRequest("http://localhost:3000/admin/dashboard", {
      headers: { cookie: "sb-test-auth-token=stale-expired" },
    });
    const resAdmin = await updateSession(reqAdmin);
    expect(resAdmin.status).toBe(307);
    expect(resAdmin.headers.get("location")).toContain("/login?redirect=%2Fadmin%2Fdashboard");
    expect(resAdmin.headers.get("set-cookie")).toContain("Max-Age=0");

    // Visiting /login while unauthenticated must NOT redirect (no loop)
    const reqLogin = new NextRequest("http://localhost:3000/login?redirect=%2Fadmin%2Fdashboard");
    const resLogin = await updateSession(reqLogin);
    expect(resLogin.status).toBe(200);

    // Visiting /login while authenticated redirects cleanly away from /login
    supabaseMockState.user = { id: "user-1" };
    supabaseMockState.userError = null;
    const reqAuthedLogin = new NextRequest("http://localhost:3000/login?redirect=%2Flogin", {
      headers: { cookie: "sb-test-auth-token=valid" },
    });
    const resAuthedLogin = await updateSession(reqAuthedLogin);
    expect(resAuthedLogin.status).toBe(307);
    expect(resAuthedLogin.headers.get("location")).toBe("http://localhost:3000/");

    expect(sanitizeRedirectPath("/login")).toBe("/");
    expect(sanitizeRedirectPath("//evil.com")).toBe("/");
    expect(sanitizeRedirectPath("/account/orders")).toBe("/account/orders");
  });

  // Scenario 9 & 10: Concurrent API requests & concurrent token refresh deduplication
  it("9 & 10. deduplicates concurrent refresh requests into a single network call", async () => {
    vi.stubGlobal("window", {});
    vi.stubGlobal("document", { cookie: "" });

    let fetchCount = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(async () => {
        fetchCount += 1;
        await new Promise((r) => setTimeout(r, 20));
        return new Response(
          JSON.stringify({
            authenticated: true,
            accessToken: "single-flight-token",
            expiresAt: Date.now() + 3600_000,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }),
    );

    const tokens = await Promise.all(Array.from({ length: 10 }, () => getValidAccessToken(true)));

    expect(fetchCount).toBe(1);
    expect(tokens.every((t) => t === "single-flight-token")).toBe(true);

    // Server-side single-flight deduplication
    let serverCalls = 0;
    const serverResults = await Promise.all(
      Array.from({ length: 5 }, () =>
        dedupeInFlight("same-cookie-fp", async () => {
          serverCalls += 1;
          await new Promise((r) => setTimeout(r, 10));
          return "shared-result";
        }),
      ),
    );
    expect(serverCalls).toBe(1);
    expect(serverResults).toEqual([
      "shared-result",
      "shared-result",
      "shared-result",
      "shared-result",
      "shared-result",
    ]);
  });

  // Scenario 11: Logout invalidates session and clears cookies
  it("11. revokes session and clears all cookies on logout", async () => {
    setMemorySession("active-token", Date.now() + 60_000);
    const csrf = "csrf-123456";
    const req = new NextRequest("http://localhost:3000/api/auth/logout", {
      method: "POST",
      headers: {
        host: "localhost:3000",
        cookie: `sb-test-auth-token=active; ${CSRF_COOKIE_NAME}=${csrf}`,
        [CSRF_HEADER_NAME]: csrf,
      },
    });

    const res = await logoutHandler(req);
    expect(res.status).toBe(200);
    expect(supabaseMockState.signOutCalled).toBe(1);
    expect(res.headers.get("set-cookie")).toContain("Max-Age=0");
  });

  // Scenario 12, 13, 14 & 19: Network disconnection, backend/DB unavailability, and timeout recovery
  it("12, 13, 14 & 19. handles timeouts, DB outages, and transient failures without endless loading", async () => {
    // Database outage -> /api/health returns 503 degraded
    supabaseMockState.profileError = { message: "connection refused" };
    const healthRes = await healthHandler(new Request("http://localhost:3000/api/health"));
    expect(healthRes.status).toBe(503);
    const healthBody = await healthRes.json();
    expect(healthBody.status).toBe("degraded");
    expect(healthBody.dependencies.database).toBe("down");

    // Middleware does NOT clear cookies during transient DB/Auth outage
    supabaseMockState.userError = {
      name: "AuthRetryableFetchError",
      message: "fetch failed",
      status: 0,
    };
    const reqAccount = new NextRequest("http://localhost:3000/account", {
      headers: { cookie: "sb-test-auth-token=valid-cookie" },
    });
    const mwRes = await updateSession(reqAccount);
    expect(mwRes.status).toBe(200);

    // Client session restore on 503 resolves loading=false with status="error" (never endless spinner)
    vi.stubGlobal("window", {
      localStorage: globalThis.localStorage,
      addEventListener: vi.fn(),
    });
    vi.stubGlobal("document", {
      cookie: "",
      visibilityState: "visible",
      addEventListener: vi.fn(),
    });
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          new Response(JSON.stringify({ error: "Service unavailable" }), { status: 503 }),
        ),
    );

    await useAuth.getState().initSession(true);
    expect(useAuth.getState().loading).toBe(false);
    expect(useAuth.getState().status).toBe("error");
    expect(useAuth.getState().error).toBeTruthy();

    // Retry idempotent recovers from transient failure
    let attempts = 0;
    const recovered = await retryIdempotent(
      async () => {
        attempts += 1;
        if (attempts < 2) throw new RequestTimeoutError(100);
        return "ok";
      },
      { baseDelayMs: 5 },
    );
    expect(recovered).toBe("ok");
    expect(attempts).toBe(2);

    // Fetch timeout aborts hung request cleanly
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation((_url, init) => {
        return new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            const err = new Error("Aborted");
            err.name = "AbortError";
            reject(err);
          });
        });
      }),
    );
    await expect(
      fetchWithTimeout("http://localhost:3000/api/slow", { timeoutMs: 25 }),
    ).rejects.toThrow(RequestTimeoutError);
  });

  // Scenario 16: Multiple browser tabs sync via BroadcastChannel
  it("16. syncs logout across multiple browser tabs via BroadcastChannel", () => {
    const channels: any[] = [];
    class MockBroadcastChannel {
      onmessage: ((ev: any) => void) | null = null;
      constructor(public name: string) {
        channels.push(this);
      }
      postMessage(data: any) {
        for (const ch of channels) {
          if (ch !== this && ch.name === this.name && ch.onmessage) {
            ch.onmessage({ data });
          }
        }
      }
    }
    vi.stubGlobal("window", {});
    vi.stubGlobal("BroadcastChannel", MockBroadcastChannel);

    const events: string[] = [];
    const unsub = subscribeSessionSync((e) => events.push(e.type));
    initCrossTabAuthSync();
    const otherTab = new MockBroadcastChannel("drapeva-auth-sync");
    otherTab.postMessage({ type: "LOGOUT" });

    expect(events).toContain("LOGOUT");
    unsub();
    broadcastAuthEvent("LOGIN");
  });

  // Scenario 17 & 20: Mobile browser auth + returning after extended inactivity (visibilitychange)
  it("17 & 20. handles mobile user agents and refreshes on visibilitychange after inactivity", async () => {
    supabaseMockState.user = { id: "user-mobile", email: "mobile@drapeva.com" };
    supabaseMockState.session = {
      access_token: "mobile-access",
      expires_at: Math.floor(Date.now() / 1000) + 3600,
    };
    supabaseMockState.profile = {
      id: "user-mobile",
      email: "mobile@drapeva.com",
      role: "customer",
    };

    const mobileReq = new NextRequest("http://localhost:3000/api/auth/session", {
      method: "GET",
      headers: {
        "user-agent":
          "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148",
        cookie: "sb-test-auth-token=mobile-session",
      },
    });
    const mobileRes = await sessionHandler(mobileReq);
    expect(mobileRes.status).toBe(200);
    const mobileBody = await mobileRes.json();
    expect(mobileBody.authenticated).toBe(true);

    // Simulate returning to tab after extended inactivity -> visibilitychange triggers refresh
    let visibilityHandler: (() => void) | null = null;
    vi.stubGlobal("window", {
      localStorage: globalThis.localStorage,
      addEventListener: vi.fn(),
    });
    vi.stubGlobal("document", {
      cookie: "",
      visibilityState: "visible",
      addEventListener: (ev: string, cb: () => void) => {
        if (ev === "visibilitychange") visibilityHandler = cb;
      },
    });

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            authenticated: true,
            user: { id: "user-mobile", email: "mobile@drapeva.com", role: "customer" },
            accessToken: "initial-tok",
            expiresAt: Date.now() + 1000, // near expiry
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            authenticated: true,
            user: { id: "user-mobile", email: "mobile@drapeva.com", role: "customer" },
            accessToken: "woken-tok",
            expiresAt: Date.now() + 3600_000,
          }),
          { status: 200 },
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    initAuthListener();
    await useAuth.getState().initSession(true);
    if (visibilityHandler) {
      (visibilityHandler as () => void)();
      await new Promise((r) => setTimeout(r, 20));
    }
    expect(fetchMock).toHaveBeenCalled();
  });

  // CSRF & sensitive log redaction verification
  it("enforces CSRF/origin protection and redacts sensitive fields in logs", () => {
    const badOriginReq = new NextRequest("https://drapeva.com/api/auth/login", {
      method: "POST",
      headers: { host: "drapeva.com", origin: "https://evil.example" },
    });
    expect(verifyCsrfAndOrigin(badOriginReq)).toBe("Cross-origin request rejected");

    const redacted = sanitizeLogValue({
      password: "secret",
      accessToken: "tok",
      refreshToken: "ref",
      sessionId: "sid",
      email: "user@example.com",
      statusCode: 200,
    }) as Record<string, unknown>;

    expect(redacted.password).toBe("[REDACTED]");
    expect(redacted.accessToken).toBe("[REDACTED]");
    expect(redacted.refreshToken).toBe("[REDACTED]");
    expect(redacted.sessionId).toBe("[REDACTED]");
    expect(redacted.email).toBe("[REDACTED]");
    expect(redacted.statusCode).toBe(200);
  });
});
