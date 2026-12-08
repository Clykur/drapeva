import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createRouteHandlerClient } from "@/lib/supabase/server";
import { verifyCsrfAndOrigin } from "@/lib/auth/cookies";
import { PRIVATE_NO_STORE_HEADERS } from "@/lib/auth/server-session";
import { getAppUrl } from "@/lib/env";
import { createRequestId, logger } from "@/lib/logger";

export const runtime = "nodejs";

const ForgotSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address"),
});

export async function POST(request: NextRequest) {
  const requestId = request.headers.get("x-request-id") || createRequestId();

  const csrfError = verifyCsrfAndOrigin(request);
  if (csrfError) {
    return NextResponse.json(
      { error: csrfError },
      { status: 403, headers: PRIVATE_NO_STORE_HEADERS },
    );
  }

  try {
    const raw = await request.json().catch(() => null);
    const parsed = ForgotSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Email is required" },
        { status: 400, headers: PRIVATE_NO_STORE_HEADERS },
      );
    }

    const origin = request.headers.get("origin") || getAppUrl();
    const { supabase, applyCookies } = createRouteHandlerClient(request);

    const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
      redirectTo: `${origin.replace(/\/$/, "")}/reset-password`,
    });

    if (error) {
      logger.warn("Forgot password request error", {
        requestId,
        category: "AUTH_FAILURE",
        error: error.message,
      });
      return NextResponse.json(
        { error: error.message },
        { status: 400, headers: PRIVATE_NO_STORE_HEADERS },
      );
    }

    const res = NextResponse.json(
      { message: "Recovery instructions sent if account exists" },
      { status: 200, headers: PRIVATE_NO_STORE_HEADERS },
    );
    applyCookies(res);
    return res;
  } catch (err) {
    logger.error("Forgot password exception", {
      requestId,
      category: "AUTH_FAILURE",
      error: err,
    });
    return NextResponse.json(
      { error: "Unable to send password recovery email" },
      { status: 500, headers: PRIVATE_NO_STORE_HEADERS },
    );
  }
}
