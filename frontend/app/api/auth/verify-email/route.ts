import { NextResponse, type NextRequest } from "next/server";
import { createRouteHandlerClient } from "@/lib/supabase/server";
import { verifyCsrfAndOrigin } from "@/lib/auth/cookies";
import { PRIVATE_NO_STORE_HEADERS } from "@/lib/auth/server-session";
import { createRequestId, logger } from "@/lib/logger";

export const runtime = "nodejs";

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
    const body = await request.json().catch(() => null);
    const token = body?.token;
    if (!token || typeof token !== "string") {
      return NextResponse.json(
        { error: "Verification token is required" },
        { status: 400, headers: PRIVATE_NO_STORE_HEADERS },
      );
    }

    const { supabase, applyCookies } = createRouteHandlerClient(request);
    const { error } = await supabase.auth.verifyOtp({
      token_hash: token,
      type: "email",
    });

    if (error) {
      return NextResponse.json(
        { error: error.message },
        { status: 400, headers: PRIVATE_NO_STORE_HEADERS },
      );
    }

    const res = NextResponse.json(
      { success: true },
      { status: 200, headers: PRIVATE_NO_STORE_HEADERS },
    );
    applyCookies(res);
    return res;
  } catch (err) {
    logger.error("Email verification exception", {
      requestId,
      category: "AUTH_FAILURE",
      error: err,
    });
    return NextResponse.json(
      { error: "Failed to verify email" },
      { status: 500, headers: PRIVATE_NO_STORE_HEADERS },
    );
  }
}
