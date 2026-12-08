import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { PRIVATE_NO_STORE_HEADERS } from "@/lib/auth/server-session";
import { createRequestId, logger } from "@/lib/logger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const requestId = request.headers.get("x-request-id") || createRequestId();
  const start = Date.now();

  const supabaseConfigured = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY &&
    process.env.SUPABASE_SERVICE_ROLE_KEY,
  );

  let dbStatus: "up" | "down" = "down";
  let dbLatencyMs: number | null = null;

  if (supabaseConfigured) {
    const dbStart = Date.now();
    try {
      const admin = getSupabaseAdmin();
      const { error } = await admin.from("profiles").select("id").limit(1);
      if (!error) {
        dbStatus = "up";
        dbLatencyMs = Date.now() - dbStart;
      } else {
        logger.warn("Frontend health check DB query error", {
          requestId,
          category: "DB_CONNECTIVITY_FAILED",
          error: error.message,
        });
      }
    } catch (err) {
      logger.error("Frontend health check DB exception", {
        requestId,
        category: "DB_CONNECTIVITY_FAILED",
        error: err,
      });
    }
  }

  const healthy = supabaseConfigured && dbStatus === "up";
  return NextResponse.json(
    {
      status: healthy ? "healthy" : "degraded",
      timestamp: new Date().toISOString(),
      durationMs: Date.now() - start,
      dependencies: {
        database: dbStatus,
        dbLatencyMs,
        envConfigured: supabaseConfigured,
      },
    },
    { status: healthy ? 200 : 503, headers: PRIVATE_NO_STORE_HEADERS },
  );
}
