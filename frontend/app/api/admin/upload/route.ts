import { NextResponse, type NextRequest } from "next/server";
import { createRouteHandlerClient } from "@/lib/supabase/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { verifyCsrfAndOrigin } from "@/lib/auth/cookies";
import { PRIVATE_NO_STORE_HEADERS } from "@/lib/auth/server-session";
import { createRequestId, logger } from "@/lib/logger";

export const runtime = "nodejs";

const ALLOWED_BUCKETS = new Set(["product-images", "collection-images", "banner-images"]);
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10MB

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
    const { supabase } = createRouteHandlerClient(request);
    const {
      data: { user },
      error: authErr,
    } = await supabase.auth.getUser();

    if (authErr || !user) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401, headers: PRIVATE_NO_STORE_HEADERS },
      );
    }

    const supabaseAdmin = getSupabaseAdmin();
    const { data: profile } = await supabaseAdmin
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();

    if (profile?.role !== "admin") {
      return NextResponse.json(
        { error: "Forbidden. Admin access required." },
        { status: 403, headers: PRIVATE_NO_STORE_HEADERS },
      );
    }

    const formData = await request.formData();
    const file = formData.get("file") as File | null;
    const folder = formData.get("folder") as string | null;
    const bucket = formData.get("bucket") as string | null;

    if (!file || !folder || !bucket) {
      return NextResponse.json(
        { error: "Missing required fields" },
        { status: 400, headers: PRIVATE_NO_STORE_HEADERS },
      );
    }

    if (!ALLOWED_BUCKETS.has(bucket)) {
      return NextResponse.json(
        { error: "Invalid storage bucket" },
        { status: 400, headers: PRIVATE_NO_STORE_HEADERS },
      );
    }

    if (file.size > MAX_UPLOAD_BYTES) {
      return NextResponse.json(
        { error: "File exceeds maximum allowed size of 10MB" },
        { status: 400, headers: PRIVATE_NO_STORE_HEADERS },
      );
    }

    if (!file.type.startsWith("image/")) {
      return NextResponse.json(
        { error: "Only image uploads are allowed" },
        { status: 400, headers: PRIVATE_NO_STORE_HEADERS },
      );
    }

    const { data: buckets } = await supabaseAdmin.storage.listBuckets();
    if (!buckets?.some((b) => b.name === bucket)) {
      await supabaseAdmin.storage.createBucket(bucket, { public: true });
    }

    const safeFolder = folder.replace(/[^a-zA-Z0-9_-]/g, "");
    const ext = (file.name.split(".").pop() || "jpg").replace(/[^a-zA-Z0-9]/g, "");
    const unique = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const path = `${safeFolder || "uploads"}/${unique}.${ext}`;

    const { error } = await supabaseAdmin.storage
      .from(bucket)
      .upload(path, file, { cacheControl: "3600", upsert: false, contentType: file.type });

    if (error) {
      logger.error("Admin upload failed", {
        requestId,
        category: "DB_CONNECTIVITY_FAILED",
        error: error.message,
      });
      return NextResponse.json(
        { error: error.message },
        { status: 500, headers: PRIVATE_NO_STORE_HEADERS },
      );
    }

    const { data } = supabaseAdmin.storage.from(bucket).getPublicUrl(path);
    return NextResponse.json({ url: data.publicUrl }, { headers: PRIVATE_NO_STORE_HEADERS });
  } catch (err) {
    logger.error("Admin upload exception", {
      requestId,
      category: "RUNTIME_ERROR",
      error: err,
    });
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Upload failed" },
      { status: 500, headers: PRIVATE_NO_STORE_HEADERS },
    );
  }
}
