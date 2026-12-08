import { NextResponse, type NextRequest } from "next/server";
import { createRouteHandlerClient } from "@/lib/supabase/server";
import { clearAuthCookiesOnResponse, verifyCsrfAndOrigin } from "@/lib/auth/cookies";
import { attachCsrfCookieIfMissing, PRIVATE_NO_STORE_HEADERS } from "@/lib/auth/server-session";

// Uses Supabase SSR (Node.js cookie APIs) — pin to Node.js runtime.
export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const csrfError = verifyCsrfAndOrigin(request);
  if (csrfError) {
    return NextResponse.json(
      { error: csrfError },
      { status: 403, headers: PRIVATE_NO_STORE_HEADERS },
    );
  }

  try {
    const { email, password, action } = await request.json();
    const { supabase, applyCookies } = createRouteHandlerClient(request);

    if (action === "login") {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error || !data.session) {
        return NextResponse.json(
          { error: error?.message || "Login failed" },
          { status: 400, headers: PRIVATE_NO_STORE_HEADERS },
        );
      }
      const res = NextResponse.json(
        {
          user: data.user,
          accessToken: data.session.access_token,
          expiresAt: data.session.expires_at ? data.session.expires_at * 1000 : undefined,
        },
        { headers: PRIVATE_NO_STORE_HEADERS },
      );
      applyCookies(res);
      attachCsrfCookieIfMissing(request, res);
      return res;
    } else if (action === "register") {
      const { data, error } = await supabase.auth.signUp({ email, password });
      if (error) {
        return NextResponse.json(
          { error: error.message },
          { status: 400, headers: PRIVATE_NO_STORE_HEADERS },
        );
      }
      const res = NextResponse.json({ user: data.user }, { headers: PRIVATE_NO_STORE_HEADERS });
      applyCookies(res);
      return res;
    } else if (action === "logout") {
      const { error } = await supabase.auth.signOut();
      const res = NextResponse.json(
        { success: !error },
        { status: error ? 500 : 200, headers: PRIVATE_NO_STORE_HEADERS },
      );
      applyCookies(res);
      clearAuthCookiesOnResponse(
        res,
        request.cookies.getAll().map((c) => c.name),
        request,
      );
      return res;
    }

    return NextResponse.json(
      { error: "Invalid action" },
      { status: 400, headers: PRIVATE_NO_STORE_HEADERS },
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Internal server error" },
      { status: 500, headers: PRIVATE_NO_STORE_HEADERS },
    );
  }
}
