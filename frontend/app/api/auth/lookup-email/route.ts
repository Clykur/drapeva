import { NextResponse, type NextRequest } from "next/server";
import { verifyCsrfAndOrigin } from "@/lib/auth/cookies";
import { findProfileByPhone, PRIVATE_NO_STORE_HEADERS } from "@/lib/auth/server-session";
import { isTransientError } from "@/lib/fetch-with-timeout";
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
    const phone = body?.phone;

    if (!phone || typeof phone !== "string") {
      return NextResponse.json(
        { error: "Phone number is required" },
        { status: 400, headers: PRIVATE_NO_STORE_HEADERS },
      );
    }

    const cleanInput = phone.replace(/\D/g, "");
    if (cleanInput.length < 10) {
      return NextResponse.json(
        { error: "Invalid phone number format. Must contain at least 10 digits." },
        { status: 400, headers: PRIVATE_NO_STORE_HEADERS },
      );
    }

    const matchedProfile = await findProfileByPhone(phone);

    if (!matchedProfile || !matchedProfile.email) {
      return NextResponse.json(
        { error: "No account found associated with this phone number" },
        { status: 404, headers: PRIVATE_NO_STORE_HEADERS },
      );
    }

    return NextResponse.json(
      { email: matchedProfile.email },
      { status: 200, headers: PRIVATE_NO_STORE_HEADERS },
    );
  } catch (err) {
    const transient = isTransientError(err);
    logger.error("Unhandled error in lookup-email API", {
      requestId,
      category: transient ? "DB_CONNECTIVITY_FAILED" : "AUTH_FAILURE",
      error: err,
    });
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Internal server error" },
      { status: transient ? 503 : 500, headers: PRIVATE_NO_STORE_HEADERS },
    );
  }
}
