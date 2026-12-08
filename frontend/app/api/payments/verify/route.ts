import { NextResponse, type NextRequest } from "next/server";
import { createRouteHandlerClient } from "@/lib/supabase/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { PaymentService } from "@/lib/services/payment";
import { EmailService } from "@/lib/services/email";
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
    const { orderId, razorpayPaymentId, razorpayOrderId, signature } = await request.json();
    if (!orderId || !razorpayPaymentId || !razorpayOrderId || !signature) {
      return NextResponse.json(
        { error: "Missing required verification details" },
        { status: 400, headers: PRIVATE_NO_STORE_HEADERS },
      );
    }

    const success = PaymentService.verifyRazorpaySignature(
      razorpayOrderId,
      razorpayPaymentId,
      signature,
    );

    if (!success) {
      return NextResponse.json(
        { error: "Payment verification failed: signature mismatch" },
        { status: 400, headers: PRIVATE_NO_STORE_HEADERS },
      );
    }

    const { supabase, applyCookies } = createRouteHandlerClient(request);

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
    const { data: existingOrder, error: fetchError } = await adminSupabase
      .from("orders")
      .select("*")
      .eq("id", orderId)
      .single();

    if (fetchError || !existingOrder) {
      return NextResponse.json(
        { error: "Order not found" },
        { status: 404, headers: PRIVATE_NO_STORE_HEADERS },
      );
    }

    if (existingOrder.user_id !== user.id && existingOrder.user_id !== null) {
      return NextResponse.json(
        { error: "Unauthorized order access" },
        { status: 403, headers: PRIVATE_NO_STORE_HEADERS },
      );
    }

    const { data: order, error: updateError } = await adminSupabase
      .from("orders")
      .update({
        payment_status: "paid",
        status: "processing",
        razorpay_payment_id: razorpayPaymentId,
        razorpay_signature: signature,
      })
      .eq("id", orderId)
      .select()
      .single();

    if (updateError || !order) {
      return NextResponse.json(
        { error: "Failed to update paid order status in Supabase" },
        { status: 500, headers: PRIVATE_NO_STORE_HEADERS },
      );
    }

    try {
      await EmailService.sendOrderConfirmation(
        order.customer_email,
        order.customer_name,
        order.id,
        order.total,
      );
    } catch (notifyErr) {
      logger.warn("Failed to send payment verification notifications", {
        requestId,
        orderId,
        error: notifyErr,
      });
    }

    const res = NextResponse.json(
      { success: true, message: "Payment verified and order updated" },
      { headers: PRIVATE_NO_STORE_HEADERS },
    );
    applyCookies(res);
    return res;
  } catch (err) {
    logger.error("Razorpay verify error", {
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
