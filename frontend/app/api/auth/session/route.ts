import { NextResponse, type NextRequest } from "next/server";
import { createRouteHandlerClient } from "@/lib/supabase/server";
import { clearAuthCookiesOnResponse, isSupabaseAuthCookie } from "@/lib/auth/cookies";
import {
  attachCsrfCookieIfMissing,
  ensureUserProfile,
  PRIVATE_NO_STORE_HEADERS,
} from "@/lib/auth/server-session";
import { dedupeInFlight, hashCookieFingerprint } from "@/lib/auth/single-flight";
import { isTransientError } from "@/lib/fetch-with-timeout";
import { createRequestId, logger } from "@/lib/logger";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const requestId = request.headers.get("x-request-id") || createRequestId();
  const allCookies = request.cookies.getAll();
  const authCookies = allCookies.filter((c) => isSupabaseAuthCookie(c.name));

  // Fast path: no session cookies at all -> unauthenticated
  if (authCookies.length === 0) {
    const res = NextResponse.json(
      { authenticated: false, user: null, code: "UNAUTHENTICATED" },
      { status: 200, headers: PRIVATE_NO_STORE_HEADERS },
    );
    attachCsrfCookieIfMissing(request, res);
    return res;
  }

  const fingerprint = await hashCookieFingerprint(
    authCookies.map((c) => `${c.name}=${c.value}`).join(";"),
  );

  try {
    const { supabase, applyCookies } = createRouteHandlerClient(request);

    const result = await dedupeInFlight(`session:${fingerprint}`, async () => {
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (userError && !user) {
        return { user: null, session: null, error: userError };
      }

      if (!user) {
        return { user: null, session: null, error: null };
      }

      const {
        data: { session },
      } = await supabase.auth.getSession();

      const profile = await ensureUserProfile(supabase, user);
      return { user, profile, session, error: null };
    });

    if (result.error && !result.user) {
      if (isTransientError(result.error)) {
        logger.warn("Session check failed due to transient Supabase error", {
          requestId,
          category: "DB_CONNECTIVITY_FAILED",
          error: result.error,
        });
        return NextResponse.json(
          {
            authenticated: false,
            error: "Session verification temporarily unavailable",
            retryable: true,
          },
          { status: 503, headers: PRIVATE_NO_STORE_HEADERS },
        );
      }

      // Session expired or invalid -> clear stale cookies
      logger.info("Session expired or invalid on restore; clearing cookies", {
        requestId,
        category: "SESSION_EXPIRED",
      });
      const expiredRes = NextResponse.json(
        { authenticated: false, user: null, code: "SESSION_EXPIRED" },
        { status: 200, headers: PRIVATE_NO_STORE_HEADERS },
      );
      applyCookies(expiredRes);
      clearAuthCookiesOnResponse(
        expiredRes,
        allCookies.map((c) => c.name),
        request,
      );
      attachCsrfCookieIfMissing(request, expiredRes);
      return expiredRes;
    }

    if (!result.user || !result.session) {
      const unauthRes = NextResponse.json(
        { authenticated: false, user: null, code: "UNAUTHENTICATED" },
        { status: 200, headers: PRIVATE_NO_STORE_HEADERS },
      );
      applyCookies(unauthRes);
      clearAuthCookiesOnResponse(
        unauthRes,
        allCookies.map((c) => c.name),
        request,
      );
      attachCsrfCookieIfMissing(request, unauthRes);
      return unauthRes;
    }

    const okRes = NextResponse.json(
      {
        authenticated: true,
        user: result.profile ?? null,
        accessToken: result.session.access_token,
        expiresAt: result.session.expires_at
          ? result.session.expires_at * 1000
          : Date.now() + 3600_000,
      },
      { status: 200, headers: PRIVATE_NO_STORE_HEADERS },
    );

    applyCookies(okRes);
    attachCsrfCookieIfMissing(request, okRes);
    return okRes;
  } catch (err) {
    const transient = isTransientError(err);
    logger.error("Session restore endpoint error", {
      requestId,
      category: transient ? "API_TIMEOUT" : "AUTH_FAILURE",
      error: err,
    });
    return NextResponse.json(
      {
        authenticated: false,
        error: "Unable to restore session right now. Please retry.",
        retryable: true,
      },
      { status: 503, headers: PRIVATE_NO_STORE_HEADERS },
    );
  }
}
