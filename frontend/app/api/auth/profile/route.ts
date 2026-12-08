import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createRouteHandlerClient } from "@/lib/supabase/server";
import { verifyCsrfAndOrigin } from "@/lib/auth/cookies";
import {
  ensureUserProfile,
  PRIVATE_NO_STORE_HEADERS,
  writeAuditLogNonBlocking,
} from "@/lib/auth/server-session";
import { createRequestId, logger } from "@/lib/logger";

export const runtime = "nodejs";

const UpdateProfileSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  phone: z.string().trim().max(25).optional(),
  avatar_url: z.string().url().optional(),
});

export async function PATCH(request: NextRequest) {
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
    const parsed = UpdateProfileSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid profile update" },
        { status: 400, headers: PRIVATE_NO_STORE_HEADERS },
      );
    }

    const { supabase, applyCookies } = createRouteHandlerClient(request);
    const {
      data: { user },
      error: authErr,
    } = await supabase.auth.getUser();

    if (authErr || !user) {
      return NextResponse.json(
        { error: "Not authenticated" },
        { status: 401, headers: PRIVATE_NO_STORE_HEADERS },
      );
    }

    const { error: updateErr } = await supabase
      .from("profiles")
      .update({ ...parsed.data, updated_at: new Date().toISOString() })
      .eq("id", user.id);

    if (updateErr) {
      return NextResponse.json(
        { error: updateErr.message },
        { status: 400, headers: PRIVATE_NO_STORE_HEADERS },
      );
    }

    const profile = await ensureUserProfile(supabase, user);

    writeAuditLogNonBlocking({
      action: "Updated profile",
      resource_type: "user",
      resource_id: user.id,
      admin_email: user.email || null,
      admin_id: user.id,
    });

    const res = NextResponse.json(
      { user: profile },
      { status: 200, headers: PRIVATE_NO_STORE_HEADERS },
    );
    applyCookies(res);
    return res;
  } catch (err) {
    logger.error("Profile update exception", {
      requestId,
      category: "AUTH_FAILURE",
      error: err,
    });
    return NextResponse.json(
      { error: "Failed to update profile" },
      { status: 500, headers: PRIVATE_NO_STORE_HEADERS },
    );
  }
}
