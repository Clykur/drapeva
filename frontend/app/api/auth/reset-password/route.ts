import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createRouteHandlerClient } from "@/lib/supabase/server";
import { verifyCsrfAndOrigin } from "@/lib/auth/cookies";
import { PRIVATE_NO_STORE_HEADERS, writeAuditLogNonBlocking } from "@/lib/auth/server-session";
import { createRequestId, logger } from "@/lib/logger";

export const runtime = "nodejs";

const ResetSchema = z.object({
  code: z.string().optional(),
  token: z.string().optional(),
  password: z.string().min(6, "Password must be at least 6 characters"),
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
    const parsed = ResetSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid reset request" },
        { status: 400, headers: PRIVATE_NO_STORE_HEADERS },
      );
    }

    const { code, token, password } = parsed.data;
    const { supabase, applyCookies } = createRouteHandlerClient(request);

    if (code) {
      const { error: exchangeErr } = await supabase.auth.exchangeCodeForSession(code);
      if (exchangeErr) {
        return NextResponse.json(
          { error: "Reset link is invalid or has expired. Please request a new one." },
          { status: 400, headers: PRIVATE_NO_STORE_HEADERS },
        );
      }
    } else if (token) {
      const { error: otpErr } = await supabase.auth.verifyOtp({
        token_hash: token,
        type: "recovery",
      });
      if (otpErr) {
        return NextResponse.json(
          { error: "Reset token is invalid or has expired. Please request a new one." },
          { status: 400, headers: PRIVATE_NO_STORE_HEADERS },
        );
      }
    }

    const {
      data: { user },
      error: userErr,
    } = await supabase.auth.getUser();

    if (userErr || !user) {
      return NextResponse.json(
        { error: "Reset session has expired. Please request a new password reset link." },
        { status: 401, headers: PRIVATE_NO_STORE_HEADERS },
      );
    }

    const { error: updateErr } = await supabase.auth.updateUser({ password });
    if (updateErr) {
      return NextResponse.json(
        { error: updateErr.message },
        { status: 400, headers: PRIVATE_NO_STORE_HEADERS },
      );
    }

    writeAuditLogNonBlocking({
      action: "Reset password",
      resource_type: "user",
      resource_id: user.id,
      admin_email: user.email || null,
      admin_id: user.id,
    });

    const res = NextResponse.json(
      { success: true, message: "Password reset successful" },
      { status: 200, headers: PRIVATE_NO_STORE_HEADERS },
    );
    applyCookies(res);
    return res;
  } catch (err) {
    logger.error("Reset password exception", {
      requestId,
      category: "AUTH_FAILURE",
      error: err,
    });
    return NextResponse.json(
      { error: "Failed to reset password" },
      { status: 500, headers: PRIVATE_NO_STORE_HEADERS },
    );
  }
}
