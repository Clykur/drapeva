import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { Database, MakeDatabaseCompat } from "./types";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  buildAuthCookieOptions,
  clearAuthCookiesOnResponse,
  isSupabaseAuthCookie,
  sanitizeRedirectPath,
  type CookieOptionsInput,
} from "../auth/cookies";
import { createFetchWithTimeout, isTransientError } from "../fetch-with-timeout";
import { logger } from "../logger";

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  });

  const nextPath = request.nextUrl.pathname;
  const allCookies = request.cookies.getAll();
  const hasSessionCookie = allCookies.some((c) => isSupabaseAuthCookie(c.name));

  const isAdminRoute = nextPath.startsWith("/admin");
  const isAccountRoute = nextPath.startsWith("/account");
  const isCheckoutRoute = nextPath.startsWith("/checkout");
  const isProtectedRoute = isAdminRoute || isAccountRoute || isCheckoutRoute;
  const isAuthPage = nextPath === "/login" || nextPath === "/register";

  // Fast path: anonymous visitors on public pages with no session cookie
  // do not need a remote Supabase Auth roundtrip.
  if (!hasSessionCookie && !isProtectedRoute) {
    return supabaseResponse;
  }

  // Protected route with no auth cookie at all -> redirect immediately without network wait
  if (!hasSessionCookie && isProtectedRoute) {
    const url = new URL("/login", request.url);
    url.searchParams.set("redirect", nextPath + request.nextUrl.search);
    url.searchParams.set(
      "message",
      isAdminRoute
        ? "Please sign in to continue."
        : isCheckoutRoute
          ? "Please sign in to continue shopping."
          : "Please sign in to access your account.",
    );
    return NextResponse.redirect(url);
  }

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      global: {
        fetch: createFetchWithTimeout(5000),
      },
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet: { name: string; value: string; options?: CookieOptionsInput }[]) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          supabaseResponse = NextResponse.next({
            request,
          });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(
              name,
              value,
              buildAuthCookieOptions(options, request, value === "") as Parameters<
                typeof supabaseResponse.cookies.set
              >[2],
            ),
          );
        },
      },
    },
  ) as unknown as SupabaseClient<MakeDatabaseCompat<Database>>;

  let user: { id: string } | null = null;
  let transientFailure = false;

  try {
    const result = await supabase.auth.getUser();
    user = result.data?.user ?? null;

    if (!user && result.error) {
      if (isTransientError(result.error)) {
        transientFailure = true;
        logger.warn("Middleware transient failure reaching Supabase auth", {
          category: "DB_CONNECTIVITY_FAILED",
          path: nextPath,
          error: result.error.message,
        });
      } else {
        // Definitive invalid/expired/revoked session -> purge stale cookies
        logger.info("Middleware cleared expired/invalid session cookies", {
          category: "SESSION_EXPIRED",
          path: nextPath,
        });
        clearAuthCookiesOnResponse(
          supabaseResponse,
          allCookies.map((c) => c.name),
          request,
        );
      }
    }
  } catch (err) {
    transientFailure = true;
    logger.warn("Middleware exception reaching Supabase auth", {
      category: "API_TIMEOUT",
      path: nextPath,
      error: err,
    });
  }

  // Redirect away from /login or /register if already positively authenticated
  if (isAuthPage && user) {
    const redirectTarget = sanitizeRedirectPath(request.nextUrl.searchParams.get("redirect"), "/");
    const redirectResponse = NextResponse.redirect(new URL(redirectTarget, request.url));
    for (const cookie of supabaseResponse.cookies.getAll()) {
      redirectResponse.cookies.set(cookie);
    }
    return redirectResponse;
  }

  // Protected routes: redirect only when positively unauthenticated (not on transient outage;
  // transient outages fall through to client-side session restoration with retry UI).
  if (isProtectedRoute && !user && !transientFailure) {
    const url = new URL("/login", request.url);
    url.searchParams.set("redirect", nextPath + request.nextUrl.search);
    url.searchParams.set(
      "message",
      isAdminRoute
        ? "Your session has expired. Please sign in again."
        : isCheckoutRoute
          ? "Please sign in to continue shopping."
          : "Please sign in to access your account.",
    );
    const redirectResponse = NextResponse.redirect(url);
    clearAuthCookiesOnResponse(
      redirectResponse,
      allCookies.map((c) => c.name),
      request,
    );
    return redirectResponse;
  }

  // Admin role check
  if (isAdminRoute && user) {
    try {
      const { data: profile } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", user.id)
        .maybeSingle();
      if (profile && profile.role !== "admin") {
        return NextResponse.redirect(new URL("/access-denied", request.url));
      }
    } catch {
      // Profile fetch failed — AdminLayout will verify role on the client
    }
  }

  return supabaseResponse;
}
