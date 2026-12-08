import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import type { Database, MakeDatabaseCompat } from "./types";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createFetchWithTimeout } from "../fetch-with-timeout";
import { buildAuthCookieOptions, type CookieOptionsInput } from "../auth/cookies";

type PendingCookie = { name: string; value: string; options?: CookieOptionsInput };

export async function createClient() {
  const cookieStore = await cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      global: {
        fetch: createFetchWithTimeout(10000),
      },
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet: PendingCookie[]) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(
                name,
                value,
                buildAuthCookieOptions(options, undefined, value === "") as Parameters<
                  typeof cookieStore.set
                >[2],
              ),
            );
          } catch {
            // Safe to ignore if called from a Server Component where cookies cannot be set
          }
        },
      },
    },
  ) as unknown as SupabaseClient<MakeDatabaseCompat<Database>>;
}

/**
 * Route-handler client that buffers Set-Cookie mutations so they can be
 * reliably attached onto the returned NextResponse with HttpOnly/Secure/SameSite.
 */
export function createRouteHandlerClient(request: NextRequest) {
  const pendingCookies: PendingCookie[] = [];

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      global: {
        fetch: createFetchWithTimeout(10000),
      },
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet: PendingCookie[]) {
          cookiesToSet.forEach(({ name, value, options }) => {
            request.cookies.set(name, value);
            pendingCookies.push({ name, value, options });
          });
        },
      },
    },
  ) as unknown as SupabaseClient<MakeDatabaseCompat<Database>>;

  const applyCookies = (response: NextResponse) => {
    for (const { name, value, options } of pendingCookies) {
      response.cookies.set(
        name,
        value,
        buildAuthCookieOptions(options, request, value === "") as Parameters<
          typeof response.cookies.set
        >[2],
      );
    }
    return response;
  };

  return { supabase, applyCookies };
}
