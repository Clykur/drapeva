import { NextResponse, type NextRequest } from "next/server";
import { createRouteHandlerClient } from "@/lib/supabase/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { PaymentService } from "@/lib/services/payment";
import { verifyCsrfAndOrigin } from "@/lib/auth/cookies";
import { PRIVATE_NO_STORE_HEADERS } from "@/lib/auth/server-session";
import { createRequestId, logger } from "@/lib/logger";

// Razorpay SDK uses Node.js crypto — must run on Node.js runtime.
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
    const { orderId, amount } = await request.json();
    if (!orderId || !amount) {
      return NextResponse.json(
        { error: "orderId and amount are required" },
        { status: 400, headers: PRIVATE_NO_STORE_HEADERS },
      );
    }

    const { supabase, applyCookies } = createRouteHandlerClient(request);

    // Primary: HttpOnly cookie session; fallback: explicit Bearer token
    let {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if ((authError || !user) && request.headers.get("authorization")?.startsWith("Bearer ")) {
      const token = request.headers.get("authorization")!.slice(7);
      const admin = getSupabaseAdmin();
      const tokenRes = await admin.auth.getUser(token);
      user = tokenRes.data?.user ?? null;
      authError = tokenRes.error;
    }

    if (authError || !user) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401, headers: PRIVATE_NO_STORE_HEADERS },
      );
    }

    const adminSupabase = getSupabaseAdmin();
    const { data: order, error } = await adminSupabase
      .from("orders")
      .select("*")
      .eq("id", orderId)
      .single();

    if (error || !order) {
      return NextResponse.json(
        { error: "Order not found" },
        { status: 404, headers: PRIVATE_NO_STORE_HEADERS },
      );
    }

    if (order.user_id !== user.id && order.user_id !== null) {
      return NextResponse.json(
        { error: "Unauthorized order access" },
        { status: 403, headers: PRIVATE_NO_STORE_HEADERS },
      );
    }

    if (Math.round(Number(order.total)) !== Math.round(Number(amount))) {
      return NextResponse.json(
        { error: "Payment amount mismatch" },
        { status: 400, headers: PRIVATE_NO_STORE_HEADERS },
      );
    }

    const rzpOrder = await PaymentService.createRazorpayOrder(orderId, order.total);

    const { error: updateError } = await adminSupabase
      .from("orders")
      .update({ razorpay_order_id: rzpOrder.id })
      .eq("id", orderId);

    if (updateError) {
      return NextResponse.json(
        { error: "Failed to update order with Razorpay ID" },
        { status: 500, headers: PRIVATE_NO_STORE_HEADERS },
      );
    }

    const res = NextResponse.json(
      {
        id: rzpOrder.id,
        amount: rzpOrder.amount,
        currency: rzpOrder.currency,
      },
      { headers: PRIVATE_NO_STORE_HEADERS },
    );
    applyCookies(res);
    return res;
  } catch (err) {
    logger.error("Razorpay create error", {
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
