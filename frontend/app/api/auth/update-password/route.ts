import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createRouteHandlerClient } from "@/lib/supabase/server";
import { verifyCsrfAndOrigin } from "@/lib/auth/cookies";
import { PRIVATE_NO_STORE_HEADERS, writeAuditLogNonBlocking } from "@/lib/auth/server-session";
import { createRequestId, logger } from "@/lib/logger";

export const runtime = "nodejs";

const UpdatePasswordSchema = z.object({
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
    const parsed = UpdatePasswordSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid password" },
        { status: 400, headers: PRIVATE_NO_STORE_HEADERS },
      );
    }

    const { supabase, applyCookies } = createRouteHandlerClient(request);
    const {
      data: { user },
      error: userErr,
    } = await supabase.auth.getUser();

    if (userErr || !user) {
      return NextResponse.json(
        { error: "Your session has expired. Please sign in again." },
        { status: 401, headers: PRIVATE_NO_STORE_HEADERS },
      );
    }

    const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
    if (error) {
      return NextResponse.json(
        { error: error.message },
        { status: 400, headers: PRIVATE_NO_STORE_HEADERS },
      );
    }

    writeAuditLogNonBlocking({
      action: "Updated password",
      resource_type: "user",
      resource_id: user.id,
      admin_email: user.email || null,
      admin_id: user.id,
    });

    const res = NextResponse.json(
      { success: true },
      { status: 200, headers: PRIVATE_NO_STORE_HEADERS },
    );
    applyCookies(res);
    return res;
  } catch (err) {
    logger.error("Update password exception", {
      requestId,
      category: "AUTH_FAILURE",
      error: err,
    });
    return NextResponse.json(
      { error: "Failed to update password" },
      { status: 500, headers: PRIVATE_NO_STORE_HEADERS },
    );
  }
}
