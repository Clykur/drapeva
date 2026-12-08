import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase";
import { verifyCsrfAndOrigin } from "@/lib/auth/cookies";
import {
  findProfileByPhone,
  PRIVATE_NO_STORE_HEADERS,
  writeAuditLogNonBlocking,
} from "@/lib/auth/server-session";
import { isTransientError } from "@/lib/fetch-with-timeout";
import { createRequestId, logger } from "@/lib/logger";

export const runtime = "nodejs";

const RegisterBodySchema = z.object({
  email: z.string().trim().email("Please enter a valid email address"),
  phone: z.string().trim().min(10, "Please enter a valid 10-digit mobile number"),
  password: z.string().min(6, "Password must be at least 6 characters"),
  name: z.string().trim().min(1, "Full name is required"),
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
    const parsed = RegisterBodySchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "All fields are required" },
        { status: 400, headers: PRIVATE_NO_STORE_HEADERS },
      );
    }

    const { email, phone, password, name } = parsed.data;
    const supabaseAdmin = getSupabaseAdmin();

    const cleanInput = phone.replace(/\D/g, "");
    if (cleanInput.length < 10) {
      return NextResponse.json(
        { error: "Invalid phone number format. Must contain at least 10 digits." },
        { status: 400, headers: PRIVATE_NO_STORE_HEADERS },
      );
    }
    const formattedPhone = phone.startsWith("+") ? phone : `+91${cleanInput.slice(-10)}`;

    // 1. Check duplicate email (indexed equality)
    const { data: existingEmail, error: emailCheckError } = await supabaseAdmin
      .from("profiles")
      .select("id")
      .eq("email", email)
      .maybeSingle();

    if (emailCheckError) {
      logger.warn("Duplicate check error for email", {
        requestId,
        category: "DB_CONNECTIVITY_FAILED",
        error: emailCheckError.message,
      });
    }
    if (existingEmail) {
      return NextResponse.json(
        { error: "Email already registered" },
        { status: 400, headers: PRIVATE_NO_STORE_HEADERS },
      );
    }

    // 2. Check duplicate phone (targeted query via indexed candidates)
    const existingPhone = await findProfileByPhone(phone);
    if (existingPhone) {
      return NextResponse.json(
        { error: "Phone number already registered" },
        { status: 400, headers: PRIVATE_NO_STORE_HEADERS },
      );
    }

    // 3. Create the user in auth.users
    const { data, error } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { name, role: "customer", phone: formattedPhone },
    });

    if (error || !data?.user) {
      const transient = isTransientError(error);
      logger.warn("Failed to create auth user", {
        requestId,
        category: transient ? "DB_CONNECTIVITY_FAILED" : "AUTH_FAILURE",
      });
      return NextResponse.json(
        {
          error: error?.message || "Failed to create user in Auth provider",
          retryable: transient,
        },
        { status: transient ? 503 : 400, headers: PRIVATE_NO_STORE_HEADERS },
      );
    }

    writeAuditLogNonBlocking({
      action: "User registered",
      resource_type: "user",
      resource_id: data.user.id,
      admin_email: email,
      admin_id: data.user.id,
    });

    return NextResponse.json(
      { user: { id: data.user.id, email: data.user.email } },
      { status: 201, headers: PRIVATE_NO_STORE_HEADERS },
    );
  } catch (err) {
    const transient = isTransientError(err);
    logger.error("Unhandled error in registration API", {
      requestId,
      category: transient ? "DB_CONNECTIVITY_FAILED" : "AUTH_FAILURE",
      error: err,
    });
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Unknown registration error",
        retryable: transient,
      },
      { status: transient ? 503 : 500, headers: PRIVATE_NO_STORE_HEADERS },
    );
  }
}
