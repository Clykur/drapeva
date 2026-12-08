import { NextResponse, type NextRequest } from "next/server";
import { createRouteHandlerClient } from "@/lib/supabase/server";
import { EmailService } from "@/lib/services/email";
import { getSupabaseAdmin } from "@/lib/supabase";
import { checkIdempotency, saveIdempotency } from "@/lib/idempotency";
import { verifyCsrfAndOrigin } from "@/lib/auth/cookies";
import { PRIVATE_NO_STORE_HEADERS } from "@/lib/auth/server-session";
import { createRequestId, logger } from "@/lib/logger";

// Uses Supabase SSR cookie APIs — pin to Node.js runtime.
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const { supabase, applyCookies } = createRouteHandlerClient(request);
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401, headers: PRIVATE_NO_STORE_HEADERS },
    );
  }

  const { data, error } = await supabase
    .from("orders")
    .select("*")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json(
      { error: error.message },
      { status: 500, headers: PRIVATE_NO_STORE_HEADERS },
    );
  }
  const res = NextResponse.json(data || [], { headers: PRIVATE_NO_STORE_HEADERS });
  applyCookies(res);
  return res;
}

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
    const { key, cachedResponse } = await checkIdempotency(request);
    if (cachedResponse) return cachedResponse;

    const body = await request.json();

    // Authenticate user from HttpOnly session cookie (never trust client-supplied user_id)
    const { supabase, applyCookies } = createRouteHandlerClient(request);
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: "Please sign in to place an order." },
        { status: 401, headers: PRIVATE_NO_STORE_HEADERS },
      );
    }

    const adminSupabase = getSupabaseAdmin();

    const { data: order, error } = await adminSupabase
      .from("orders")
      .insert({
        ...body,
        user_id: user.id,
      })
      .select()
      .single();

    if (error || !order) {
      logger.error("Order creation failed", {
        requestId,
        category: "DB_CONNECTIVITY_FAILED",
        error: error?.message,
      });
      return NextResponse.json(
        { error: error?.message || "Failed to create order" },
        { status: 500, headers: PRIVATE_NO_STORE_HEADERS },
      );
    }

    // Trigger emails asynchronously. Order creation MUST NOT fail even if emails fail.
    try {
      EmailService.sendOrderConfirmation(
        order.customer_email,
        order.customer_name,
        order.id,
        order.total,
      ).catch((err) => {
        logger.warn("Async order confirmation email failed", {
          requestId,
          orderId: order.id,
          error: err,
        });
      });
    } catch (emailErr) {
      logger.warn("Email service call failed synchronously", {
        requestId,
        orderId: order.id,
        error: emailErr,
      });
    }

    // Create Audit Log
    try {
      await adminSupabase.from("audit_logs").insert({
        action: `Created order with status ${order.status}`,
        resource_type: "order",
        resource_id: order.id,
        admin_email: user.email || null,
        admin_id: user.id,
        old_data: null,
        new_data: null,
        ip_address: null,
      });
    } catch (auditErr) {
      logger.warn("Failed to create order audit log", { requestId, error: auditErr });
    }

    if (key) {
      await saveIdempotency(key, 201, order);
    }

    const res = NextResponse.json(order, { status: 201, headers: PRIVATE_NO_STORE_HEADERS });
    applyCookies(res);
    return res;
  } catch (err) {
    logger.error("Order POST internal error", {
      requestId,
      category: "RUNTIME_ERROR",
      error: err,
    });
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Internal Server Error" },
      { status: 500, headers: PRIVATE_NO_STORE_HEADERS },
    );
  }
}
