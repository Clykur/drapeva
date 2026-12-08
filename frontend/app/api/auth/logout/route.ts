import { NextResponse, type NextRequest } from "next/server";
import { createRouteHandlerClient } from "@/lib/supabase/server";
import {
  clearAuthCookiesOnResponse,
  CSRF_COOKIE_NAME,
  verifyCsrfAndOrigin,
} from "@/lib/auth/cookies";
import { PRIVATE_NO_STORE_HEADERS, writeAuditLogNonBlocking } from "@/lib/auth/server-session";
import { createRequestId, logger } from "@/lib/logger";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const requestId = request.headers.get("x-request-id") || createRequestId();

  const csrfError = verifyCsrfAndOrigin(request);
  if (csrfError) {
    logger.warn("Logout blocked by CSRF/origin check", {
      requestId,
      category: "SECURITY_VIOLATION",
      reason: csrfError,
    });
    return NextResponse.json(
      { error: csrfError },
      { status: 403, headers: PRIVATE_NO_STORE_HEADERS },
    );
  }

  const allCookieNames = request.cookies.getAll().map((c) => c.name);
  const { supabase, applyCookies } = createRouteHandlerClient(request);

  try {
    const {
      data: { user },
    } = await supabase.auth.getUser().catch(() => ({ data: { user: null } }));

    await supabase.auth.signOut().catch((err) => {
      logger.warn("Supabase signOut warning during logout", {
        requestId,
        category: "AUTH_FAILURE",
        error: err,
      });
    });

    if (user) {
      writeAuditLogNonBlocking({
        action: "User logged out",
        resource_type: "user",
        resource_id: user.id,
        admin_email: user.email || null,
        admin_id: user.id,
      });
    }
  } catch (err) {
    logger.warn("Logout exception (clearing cookies anyway)", {
      requestId,
      category: "AUTH_FAILURE",
      error: err,
    });
  }

  const response = NextResponse.json(
    { success: true },
    { status: 200, headers: PRIVATE_NO_STORE_HEADERS },
  );

  applyCookies(response);
  clearAuthCookiesOnResponse(response, allCookieNames, request);
  // Rotate/clear CSRF token on logout
  response.cookies.set(CSRF_COOKIE_NAME, "", { path: "/", maxAge: 0 });
  return response;
}
