import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createRouteHandlerClient } from "@/lib/supabase/server";
import { verifyCsrfAndOrigin } from "@/lib/auth/cookies";
import {
  attachCsrfCookieIfMissing,
  ensureUserProfile,
  findProfileByPhone,
  PRIVATE_NO_STORE_HEADERS,
  writeAuditLogNonBlocking,
} from "@/lib/auth/server-session";
import { isTransientError } from "@/lib/fetch-with-timeout";
import { createRequestId, logger } from "@/lib/logger";

export const runtime = "nodejs";

const LoginBodySchema = z.object({
  identifier: z.string().trim().min(1, "Email or mobile number is required"),
  password: z.string().min(1, "Password is required"),
});

export async function POST(request: NextRequest) {
  const requestId = request.headers.get("x-request-id") || createRequestId();

  const csrfError = verifyCsrfAndOrigin(request);
  if (csrfError) {
    logger.warn("Login blocked by CSRF/origin check", {
      requestId,
      category: "SECURITY_VIOLATION",
      reason: csrfError,
    });
    return NextResponse.json(
      { error: csrfError },
      { status: 403, headers: PRIVATE_NO_STORE_HEADERS },
    );
  }

  try {
    const body = await request.json().catch(() => null);
    const parsed = LoginBodySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid login input" },
        { status: 400, headers: PRIVATE_NO_STORE_HEADERS },
      );
    }

    const { identifier, password } = parsed.data;
    let email = identifier;

    if (!identifier.includes("@")) {
      const cleanDigits = identifier.replace(/\D/g, "");
      if (cleanDigits.length < 10) {
        return NextResponse.json(
          { error: "Please enter a valid email or 10-digit mobile number" },
          { status: 400, headers: PRIVATE_NO_STORE_HEADERS },
        );
      }
      const matched = await findProfileByPhone(identifier);
      if (!matched || !matched.email) {
        return NextResponse.json(
          { error: "No account found associated with this phone number" },
          { status: 404, headers: PRIVATE_NO_STORE_HEADERS },
        );
      }
      email = matched.email;
    }

    const { supabase, applyCookies } = createRouteHandlerClient(request);
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error || !data?.session || !data?.user) {
      const status = isTransientError(error) ? 503 : 401;
      logger.warn("Login failed", {
        requestId,
        category: status === 503 ? "DB_CONNECTIVITY_FAILED" : "AUTH_FAILURE",
        statusCode: status,
      });
      return NextResponse.json(
        {
          error:
            status === 503
              ? "Authentication service is temporarily unavailable. Please try again."
              : error?.message || "Invalid credentials",
          retryable: status === 503,
        },
        { status, headers: PRIVATE_NO_STORE_HEADERS },
      );
    }

    const profile = await ensureUserProfile(supabase, data.user);

    writeAuditLogNonBlocking({
      action: "User logged in",
      resource_type: "user",
      resource_id: data.user.id,
      admin_email: data.user.email || null,
      admin_id: data.user.id,
    });

    const response = NextResponse.json(
      {
        authenticated: true,
        user: profile,
        accessToken: data.session.access_token,
        expiresAt: data.session.expires_at ? data.session.expires_at * 1000 : Date.now() + 3600_000,
      },
      { status: 200, headers: PRIVATE_NO_STORE_HEADERS },
    );

    applyCookies(response);
    attachCsrfCookieIfMissing(request, response);
    return response;
  } catch (err) {
    const transient = isTransientError(err);
    logger.error("Login route exception", {
      requestId,
      category: transient ? "DB_CONNECTIVITY_FAILED" : "AUTH_FAILURE",
      error: err,
    });
    return NextResponse.json(
      {
        error: transient
          ? "Unable to reach authentication server. Please try again."
          : "Authentication failed. Please try again.",
        retryable: transient,
      },
      { status: transient ? 503 : 500, headers: PRIVATE_NO_STORE_HEADERS },
    );
  }
}
