/**
 * Browser Supabase client — uses in-memory access tokens provided by
 * the server-managed HttpOnly cookie BFF (/api/auth/*).
 * Zero tokens are stored in localStorage, sessionStorage, or readable cookies.
 */

import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import type { Database, MakeDatabaseCompat } from "./types";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createFetchWithTimeout } from "../fetch-with-timeout";
import { getValidAccessToken, subscribeTokenChanges } from "../auth/token-manager";

let browserClient: SupabaseClient<MakeDatabaseCompat<Database>> | null = null;
let realtimeSubscribed = false;

export function createClient(): SupabaseClient<MakeDatabaseCompat<Database>> {
  if (typeof window !== "undefined" && browserClient) {
    return browserClient;
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";

  if (!url || !anonKey) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY. " +
        "Ensure both environment variables are configured.",
    );
  }

  const client = createSupabaseClient<MakeDatabaseCompat<Database>>(url, anonKey, {
    accessToken: async () => getValidAccessToken(false),
    db: {
      schema: "public",
    },
    global: {
      fetch: createFetchWithTimeout(15000),
    },
  }) as unknown as SupabaseClient<MakeDatabaseCompat<Database>>;

  if (typeof window !== "undefined") {
    browserClient = client;
    if (!realtimeSubscribed) {
      realtimeSubscribed = true;
      subscribeTokenChanges((token) => {
        try {
          client.realtime.setAuth(token || "");
        } catch {
          // ignore realtime auth update when socket is closed
        }
      });
    }
  }

  return client;
}
