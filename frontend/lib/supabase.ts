/**
 * Client-side Supabase singleton & server-side admin client factory.
 *
 * Browser queries use short-lived in-memory access tokens supplied by
 * /api/auth/refresh (backed by HttpOnly cookies). No auth tokens are ever
 * written to localStorage or sessionStorage.
 *
 * For server-side user-scoped usage (API routes, Server Components), use
 * @/lib/supabase/server.
 *
 * For admin/service-role operations (webhooks, user provisioning), use
 * getSupabaseAdmin() — server-side only.
 */

import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import type { Database, MakeDatabaseCompat } from "./types";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient as createBrowserSupabaseClient } from "./supabase/client";
import { createFetchWithTimeout } from "./fetch-with-timeout";

// Browser client proxy — lazy instantiation prevents import-time build failures
export const supabase = new Proxy({} as any, {
  get(_target, prop) {
    const client = createBrowserSupabaseClient();
    const value = Reflect.get(client, prop);
    if (typeof value === "function") {
      return value.bind(client);
    }
    return value;
  },
}) as unknown as SupabaseClient<MakeDatabaseCompat<Database>>;

/**
 * Returns an admin Supabase client using the service role key.
 * MUST only be called server-side (API routes / Server Actions).
 */
export const getSupabaseAdmin = (): SupabaseClient<MakeDatabaseCompat<Database>> => {
  if (typeof window !== "undefined") {
    throw new Error("getSupabaseAdmin() must never be called in the browser.");
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    throw new Error(
      "Missing env var: NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY. " +
        "This is required for admin / webhook Supabase operations.",
    );
  }
  return createSupabaseClient<MakeDatabaseCompat<Database>>(url, serviceKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
    global: {
      fetch: createFetchWithTimeout(12000),
    },
  }) as unknown as SupabaseClient<MakeDatabaseCompat<Database>>;
};
