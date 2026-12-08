import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { logger } from "../utils/logger.js";

const supabaseUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || "";

if (!supabaseUrl || !supabaseServiceKey) {
  logger.error(
    "SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is not defined in environment variables!",
    { category: "DB_CONNECTIVITY_FAILED" },
  );
}

function createFetchWithTimeout(timeoutMs = 12000): typeof fetch {
  return async (
    input: Parameters<typeof fetch>[0],
    init?: Parameters<typeof fetch>[1],
  ): Promise<Response> => {
    const controller = new AbortController();
    const callerSignal = init?.signal;
    const onAbort = () => controller.abort(callerSignal?.reason);
    if (callerSignal) {
      if (callerSignal.aborted) controller.abort(callerSignal.reason);
      else callerSignal.addEventListener("abort", onAbort, { once: true });
    }
    const timer = setTimeout(
      () => controller.abort(new Error(`Timeout after ${timeoutMs}ms`)),
      timeoutMs,
    );
    try {
      return await fetch(input, { ...init, signal: controller.signal });
    } finally {
      clearTimeout(timer);
      if (callerSignal) callerSignal.removeEventListener("abort", onAbort);
    }
  };
}

export const supabase: SupabaseClient = createClient(supabaseUrl, supabaseServiceKey, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
  },
  global: {
    fetch: createFetchWithTimeout(12000),
  },
});

export async function getSupabaseClient(): Promise<SupabaseClient> {
  return supabase;
}

export async function checkDatabaseHealth(
  timeoutMs = 5000,
): Promise<{ healthy: boolean; latencyMs: number; error?: string }> {
  const start = Date.now();
  try {
    const timeoutPromise = new Promise<never>((_, reject) => {
      setTimeout(
        () => reject(new Error(`Database health check timed out (${timeoutMs}ms)`)),
        timeoutMs,
      );
    });
    const queryPromise = supabase.from("profiles").select("id").limit(1);
    const { error } = await Promise.race([queryPromise, timeoutPromise]);
    const latencyMs = Date.now() - start;
    if (error) {
      return { healthy: false, latencyMs, error: error.message };
    }
    return { healthy: true, latencyMs };
  } catch (err) {
    return {
      healthy: false,
      latencyMs: Date.now() - start,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export class SupabaseStorageService {
  static async uploadImage(fileBuffer: Buffer, folder: string = "maaya"): Promise<string> {
    const client = supabase;
    const filename = `${folder}/${Date.now()}-${Math.random().toString(36).substring(4)}.jpg`;

    try {
      const { error } = await client.storage.from("maaya-assets").upload(filename, fileBuffer, {
        contentType: "image/jpeg",
        cacheControl: "3600",
        upsert: true,
      });

      if (error) {
        logger.error("Supabase storage upload error", { message: error.message });
        return `https://images.unsplash.com/photo-1610189012906-4c0aa9b9781e?w=600&q=80`;
      }

      const { data: urlData } = client.storage.from("maaya-assets").getPublicUrl(filename);

      return urlData.publicUrl;
    } catch (err: unknown) {
      logger.error("Supabase upload failed", {
        message: err instanceof Error ? err.message : String(err),
      });
      return `https://images.unsplash.com/photo-1610189012906-4c0aa9b9781e?w=600&q=80`;
    }
  }
}
