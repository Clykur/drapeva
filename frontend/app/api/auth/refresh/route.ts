import { NextResponse, type NextRequest } from "next/server";
import { createRouteHandlerClient } from "@/lib/supabase/server";
import {
  clearAuthCookiesOnResponse,
  isSupabaseAuthCookie,
  verifyCsrfAndOrigin,
} from "@/lib/auth/cookies";
import {
  attachCsrfCookieIfMissing,
  ensureUserProfile,
  PRIVATE_NO_STORE_HEADERS,
} from "@/lib/auth/server-session";
import { dedupeInFlight, hashCookieFingerprint } from "@/lib/auth/single-flight";
import { isTransientError } from "@/lib/fetch-with-timeout";
import { createRequestId, logger } from "@/lib/logger";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const requestId = request.headers.get("x-request-id") || createRequestId();

  const csrfError = verifyCsrfAndOrigin(request);
  if (csrfError) {
    logger.warn("Refresh blocked by CSRF/origin check", {
      requestId,
      category: "SECURITY_VIOLATION",
      reason: csrfError,
    });
    return NextResponse.json(
      { error: csrfError },
      { status: 403, headers: PRIVATE_NO_STORE_HEADERS },
    );
  }

  const allCookies = request.cookies.getAll();
  const authCookies = allCookies.filter((c) => isSupabaseAuthCookie(c.name));

  if (authCookies.length === 0) {
    return NextResponse.json(
      { authenticated: false, code: "UNAUTHENTICATED", error: "No active session" },
      { status: 401, headers: PRIVATE_NO_STORE_HEADERS },
    );
  }

  const fingerprint = await hashCookieFingerprint(
    authCookies.map((c) => `${c.name}=${c.value}`).join(";"),
  );

  try {
    const { supabase, applyCookies } = createRouteHandlerClient(request);

    const outcome = await dedupeInFlight(`refresh:${fingerprint}`, async () => {
      const { data, error } = await supabase.auth.refreshSession();
      if (error || !data?.session || !data?.user) {
        return { session: null, user: null, profile: null, error };
      }
      const profile = await ensureUserProfile(supabase, data.user);
      return { session: data.session, user: data.user, profile, error: null };
    });

    if (outcome.error || !outcome.session || !outcome.user) {
      if (isTransientError(outcome.error)) {
        logger.warn("Token refresh transient failure", {
          requestId,
          category: "TOKEN_REFRESH_FAILED",
          error: outcome.error,
        });
        return NextResponse.json(
          {
            authenticated: false,
            error: "Session refresh temporarily unavailable",
            retryable: true,
          },
          { status: 503, headers: PRIVATE_NO_STORE_HEADERS },
        );
      }

      logger.info("Refresh token expired or revoked; clearing cookies", {
        requestId,
        category: "SESSION_EXPIRED",
      });
      const res = NextResponse.json(
        { authenticated: false, code: "SESSION_EXPIRED", error: "Session expired" },
        { status: 401, headers: PRIVATE_NO_STORE_HEADERS },
      );
      applyCookies(res);
      clearAuthCookiesOnResponse(
        res,
        allCookies.map((c) => c.name),
        request,
      );
      return res;
    }

    const okRes = NextResponse.json(
      {
        authenticated: true,
        user: outcome.profile ?? null,
        accessToken: outcome.session.access_token,
        expiresAt: outcome.session.expires_at
          ? outcome.session.expires_at * 1000
          : Date.now() + 3600_000,
      },
      { status: 200, headers: PRIVATE_NO_STORE_HEADERS },
    );

    applyCookies(okRes);
    attachCsrfCookieIfMissing(request, okRes);
    return okRes;
  } catch (err) {
    const transient = isTransientError(err);
    logger.error("Refresh route exception", {
      requestId,
      category: transient ? "API_TIMEOUT" : "TOKEN_REFRESH_FAILED",
      error: err,
    });
    return NextResponse.json(
      {
        authenticated: false,
        error: "Unable to refresh session",
        retryable: true,
      },
      { status: 503, headers: PRIVATE_NO_STORE_HEADERS },
    );
  }
}
