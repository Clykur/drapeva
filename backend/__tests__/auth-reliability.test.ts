import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { EventEmitter } from "events";
import { PassThrough, Readable } from "stream";

vi.hoisted(() => {
  process.env.DATABASE_URL = "postgresql://postgres:postgres@localhost:5432/drapeva";
  process.env.JWT_SECRET = "test-jwt-secret-key-at-least-16-chars";
  process.env.JWT_REFRESH_SECRET = "test-jwt-refresh-secret-key-at-least-16-chars";
  process.env.REDIS_URL = "mock";
  process.env.NODE_ENV = "test";
});

const backendMockState = {
  dbHealthy: true,
  sessionActive: true,
  profile: {
    id: "user-1",
    email: "patron@drapeva.com",
    name: "Meera",
    role: "customer",
    two_factor_enabled: false,
  },
  signInUser: {
    id: "user-1",
    email: "patron@drapeva.com",
    user_metadata: { name: "Meera" },
  },
  signInError: null as any,
};

vi.mock("../src/services/supabase.js", () => ({
  checkDatabaseHealth: async () =>
    backendMockState.dbHealthy
      ? { healthy: true, latencyMs: 4 }
      : { healthy: false, latencyMs: 5000, error: "Database connection failed" },
  getSupabaseClient: async () => ({}),
  supabase: {
    auth: {
      signInWithPassword: async () => ({
        data: { user: backendMockState.signInError ? null : backendMockState.signInUser },
        error: backendMockState.signInError,
      }),
      admin: {
        createUser: async () => ({
          data: { user: { id: "user-1", email: "patron@drapeva.com" } },
          error: null,
        }),
      },
    },
    from: (table: string) => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => {
            if (table === "UserSession") {
              return { data: { isActive: backendMockState.sessionActive }, error: null };
            }
            if (table === "profiles") {
              return { data: backendMockState.profile, error: null };
            }
            return { data: null, error: null };
          },
        }),
        limit: async () => ({
          data: backendMockState.dbHealthy ? [{ id: "1" }] : null,
          error: backendMockState.dbHealthy ? null : { message: "db down" },
        }),
      }),
      insert: () => ({
        select: () => ({
          single: async () => ({ data: { id: "sess-1" }, error: null }),
        }),
      }),
      update: () => ({
        eq: async () => ({ error: null }),
      }),
      upsert: () => ({
        select: () => ({
          single: async () => ({ data: backendMockState.profile, error: null }),
        }),
      }),
    }),
  },
}));

vi.mock("../src/services/email.js", () => ({
  EmailService: {
    sendWelcomeEmail: async () => {},
    sendEmail: async () => {},
  },
}));

import app from "../src/app.js";

async function requestApp(
  method: string,
  path: string,
  options: { body?: any; headers?: Record<string, string> } = {},
): Promise<{ status: number; headers: Record<string, string | string[]>; json: any }> {
  return new Promise((resolve) => {
    const payload = options.body ? JSON.stringify(options.body) : undefined;
    const req = new Readable({
      read() {
        if (payload) this.push(payload);
        this.push(null);
      },
    }) as any;

    req.method = method;
    req.url = path;
    req.originalUrl = path;
    req.headers = {
      ...(payload
        ? {
            "content-type": "application/json",
            "content-length": Buffer.byteLength(payload).toString(),
          }
        : {}),
      ...Object.fromEntries(
        Object.entries(options.headers || {}).map(([k, v]) => [k.toLowerCase(), v]),
      ),
    };
    const sock = new PassThrough() as any;
    sock.remoteAddress = "127.0.0.1";
    req.socket = sock;
    req.connection = req.socket;

    const resHeaders: Record<string, string | string[]> = {};
    const chunks: Buffer[] = [];
    const res = new EventEmitter() as any;
    res.statusCode = 200;
    res.headersSent = false;
    res.setHeader = (name: string, val: string | string[]) => {
      resHeaders[name.toLowerCase()] = val;
      return res;
    };
    res.getHeader = (name: string) => resHeaders[name.toLowerCase()];
    res.getHeaders = () => resHeaders;
    res.removeHeader = (name: string) => {
      delete resHeaders[name.toLowerCase()];
    };
    res.hasHeader = (name: string) => name.toLowerCase() in resHeaders;
    res.writeHead = (statusCode: number, headers?: Record<string, string | string[]>) => {
      res.statusCode = statusCode;
      if (headers) {
        for (const [k, v] of Object.entries(headers)) {
          res.setHeader(k, v);
        }
      }
      return res;
    };
    res.setTimeout = () => res;
    res.write = (chunk: any) => {
      if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
      return true;
    };
    res.end = (chunk?: any) => {
      if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
      res.headersSent = true;
      res.emit("finish");
      const raw = Buffer.concat(chunks).toString("utf8");
      let parsed: any = raw;
      try {
        parsed = JSON.parse(raw);
      } catch {
        // keep raw string
      }
      resolve({ status: res.statusCode, headers: resHeaders, json: parsed });
    };

    (app as any)(req, res);
  });
}

describe("Backend Auth, Refresh Rotation, Session Revocation & Health Checks", () => {
  beforeEach(() => {
    backendMockState.dbHealthy = true;
    backendMockState.sessionActive = true;
    backendMockState.signInError = null;
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("sets HttpOnly cookies on login, rotates refresh tokens, and handles concurrent refreshes", async () => {
    const loginRes = await requestApp("POST", "/api/auth/login", {
      body: { identifier: "patron@drapeva.com", password: "Password123" },
    });

    expect(loginRes.status).toBe(200);
    expect(loginRes.json.accessToken).toBeTruthy();
    expect(loginRes.json.refreshToken).toBeUndefined();

    const setCookies = (loginRes.headers["set-cookie"] || []) as string[];
    const cookieHeader = setCookies.map((c) => c.split(";")[0]).join("; ");
    expect(cookieHeader).toContain("drapeva_access_token=");
    expect(cookieHeader).toContain("drapeva_refresh_token=");
    expect(setCookies.join(";").toLowerCase()).toContain("httponly");

    // Concurrent refresh requests with the same HttpOnly refresh cookie must all succeed
    const refreshResults = await Promise.all([
      requestApp("POST", "/api/auth/refresh", { headers: { Cookie: cookieHeader } }),
      requestApp("POST", "/api/auth/refresh", { headers: { Cookie: cookieHeader } }),
      requestApp("POST", "/api/auth/refresh", { headers: { Cookie: cookieHeader } }),
    ]);

    expect(refreshResults.every((r) => r.status === 200)).toBe(true);
    expect(refreshResults.every((r) => Boolean(r.json.accessToken))).toBe(true);
  });

  it("rejects revoked sessions on /api/auth/me and /api/auth/refresh", async () => {
    const loginRes = await requestApp("POST", "/api/auth/login", {
      body: { identifier: "patron@drapeva.com", password: "Password123" },
    });
    const setCookies = (loginRes.headers["set-cookie"] || []) as string[];
    const cookieHeader = setCookies.map((c) => c.split(";")[0]).join("; ");

    // Simulate logout/session revocation
    backendMockState.sessionActive = false;

    const meRes = await requestApp("GET", "/api/auth/me", {
      headers: { Cookie: cookieHeader },
    });
    expect(meRes.status).toBe(401);

    const refreshRes = await requestApp("POST", "/api/auth/refresh", {
      headers: { Cookie: cookieHeader },
    });
    expect(refreshRes.status).toBe(401);

    const logoutRes = await requestApp("POST", "/api/auth/logout", {
      headers: { Cookie: cookieHeader },
    });
    expect(logoutRes.status).toBe(200);
    const clearedCookies = ((logoutRes.headers["set-cookie"] || []) as string[]).join(";");
    expect(clearedCookies).toContain("Max-Age=0");
  });

  it("reports healthy 200 when DB is up and 503 degraded when DB is down", async () => {
    const okHealth = await requestApp("GET", "/api/health");
    expect(okHealth.status).toBe(200);
    expect(okHealth.json.status).toBe("healthy");

    backendMockState.dbHealthy = false;
    const degradedHealth = await requestApp("GET", "/api/health");
    expect(degradedHealth.status).toBe(503);
    expect(degradedHealth.json.status).toBe("degraded");

    const notReady = await requestApp("GET", "/api/health/readiness");
    expect(notReady.status).toBe(503);
  });
});
