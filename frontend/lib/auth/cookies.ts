// ============================================================
// DRAPEVA — Secure Cookie, Session Lifetime & CSRF Utilities
// ============================================================

import { NextResponse, type NextRequest } from "next/server";

export const DEFAULT_SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30; // 30 days
export const CSRF_COOKIE_NAME = "drapeva-csrf";
export const CSRF_HEADER_NAME = "x-csrf-token";

export function getSessionMaxAgeSeconds(): number {
  const parsed = Number(process.env.SESSION_MAX_AGE_SECONDS);
  if (Number.isFinite(parsed) && parsed > 0) {
    return Math.floor(parsed);
  }
  return DEFAULT_SESSION_MAX_AGE_SECONDS;
}

export function isProductionEnv(): boolean {
  return process.env.NODE_ENV === "production";
}

export function isHttpsOrigin(request?: Request | NextRequest): boolean {
  if (!request) return isProductionEnv();
  const proto = request.headers.get("x-forwarded-proto");
  if (proto === "https") return true;
  try {
    const parsed = new URL(request.url);
    if (parsed.protocol === "https:") return true;
    // Allow plain HTTP cookies only on local loopback when testing next start locally
    if (
      parsed.protocol === "http:" &&
      (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1")
    ) {
      return false;
    }
  } catch {
    // fall through
  }
  return isProductionEnv();
}

export function isSupabaseAuthCookie(name: string): boolean {
  return (
    name.startsWith("sb-") && (name.includes("-auth-token") || name.includes("-code-verifier"))
  );
}

export interface CookieOptionsInput {
  domain?: string;
  path?: string;
  maxAge?: number;
  expires?: Date;
  httpOnly?: boolean;
  secure?: boolean;
  sameSite?: "lax" | "strict" | "none" | boolean;
}

/**
 * Normalizes cookie attributes for Supabase auth cookies:
 * - HttpOnly: true (protects refresh & session tokens from JS/XSS)
 * - Secure: true in production or HTTPS
 * - SameSite: "lax" (allows top-level navigations while blocking cross-site POSTs)
 * - Path: "/"
 * - Domain: optional COOKIE_DOMAIN env var
 */
export function buildAuthCookieOptions(
  incomingOptions?: CookieOptionsInput,
  request?: Request | NextRequest,
  forceClear = false,
): CookieOptionsInput {
  const isClearing = forceClear || incomingOptions?.maxAge === 0;
  const secure = isHttpsOrigin(request);
  const configuredDomain = process.env.COOKIE_DOMAIN?.trim() || undefined;

  return {
    ...incomingOptions,
    path: "/",
    httpOnly: true,
    secure,
    sameSite: "lax",
    ...(configuredDomain ? { domain: configuredDomain } : {}),
    maxAge: isClearing ? 0 : getSessionMaxAgeSeconds(),
    ...(isClearing ? { expires: new Date(0) } : {}),
  };
}

/**
 * Clears all Supabase auth cookies on a NextResponse.
 */
export function clearAuthCookiesOnResponse(
  response: NextResponse,
  cookieNames: string[],
  request?: Request | NextRequest,
): void {
  const clearOpts = buildAuthCookieOptions(undefined, request, true);
  const uniqueNames = new Set(cookieNames.filter(isSupabaseAuthCookie));
  for (const name of uniqueNames) {
    response.cookies.set(name, "", clearOpts as Parameters<typeof response.cookies.set>[2]);
  }
}

export function generateCsrfToken(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function buildCsrfCookieOptions(request?: Request | NextRequest) {
  const configuredDomain = process.env.COOKIE_DOMAIN?.trim() || undefined;
  return {
    path: "/",
    httpOnly: false, // Readable by same-origin JS to echo in x-csrf-token header
    secure: isHttpsOrigin(request),
    sameSite: "lax" as const,
    ...(configuredDomain ? { domain: configuredDomain } : {}),
    maxAge: getSessionMaxAgeSeconds(),
  };
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function extractCookieValue(cookieHeader: string | null, name: string): string | null {
  if (!cookieHeader) return null;
  const parts = cookieHeader.split(";");
  for (const part of parts) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    if (key === name) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return null;
}

/**
 * Verifies same-origin (Origin / Referer) and double-submit CSRF token when cookie is set.
 * Returns null if valid, or a descriptive error string if rejected.
 */
export function verifyCsrfAndOrigin(request: Request): string | null {
  const method = request.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
    return null;
  }

  // 1. Origin / Referer host check
  const requestHost = request.headers.get("x-forwarded-host") || request.headers.get("host") || "";
  const allowedHosts = new Set<string>();
  if (requestHost) allowedHosts.add(requestHost.toLowerCase());

  for (const envUrl of [process.env.NEXT_PUBLIC_APP_URL, process.env.NEXT_PUBLIC_SITE_URL]) {
    if (envUrl) {
      try {
        allowedHosts.add(new URL(envUrl).host.toLowerCase());
      } catch {
        // ignore invalid env URL
      }
    }
  }

  const originHeader = request.headers.get("origin");
  const refererHeader = request.headers.get("referer");

  if (originHeader && originHeader !== "null") {
    try {
      const originHost = new URL(originHeader).host.toLowerCase();
      if (allowedHosts.size > 0 && !allowedHosts.has(originHost)) {
        return "Cross-origin request rejected";
      }
    } catch {
      return "Invalid Origin header";
    }
  } else if (refererHeader) {
    try {
      const refererHost = new URL(refererHeader).host.toLowerCase();
      if (allowedHosts.size > 0 && !allowedHosts.has(refererHost)) {
        return "Cross-origin referer rejected";
      }
    } catch {
      return "Invalid Referer header";
    }
  }

  // 2. Double-submit CSRF token check when cookie is present
  const csrfCookie = extractCookieValue(request.headers.get("cookie"), CSRF_COOKIE_NAME);
  if (csrfCookie) {
    const csrfHeader = request.headers.get(CSRF_HEADER_NAME) || "";
    if (!csrfHeader || !constantTimeEqual(csrfCookie, csrfHeader)) {
      return "Invalid or missing CSRF token";
    }
  }

  return null;
}

/**
 * Validates redirect targets so they stay internal and cannot redirect back to auth pages.
 */
export function sanitizeRedirectPath(raw: string | null | undefined, fallback = "/"): string {
  if (!raw || typeof raw !== "string") return fallback;
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return fallback;
  if (trimmed.startsWith("/login") || trimmed.startsWith("/register")) return fallback;
  return trimmed;
}
