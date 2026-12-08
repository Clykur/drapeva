// ============================================================
// DRAPEVA — Server-Side Profile & Session Helpers
// ============================================================

import { NextResponse, type NextRequest } from "next/server";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { getSupabaseAdmin } from "../supabase";
import { buildCsrfCookieOptions, CSRF_COOKIE_NAME, generateCsrfToken } from "./cookies";
import type { Database, MakeDatabaseCompat } from "../supabase/types";
import type { Profile } from "../types";

export const PRIVATE_NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, private",
  Pragma: "no-cache",
};

export function attachCsrfCookieIfMissing(
  request: NextRequest,
  response: NextResponse,
): NextResponse {
  if (!request.cookies.get(CSRF_COOKIE_NAME)?.value) {
    response.cookies.set(CSRF_COOKIE_NAME, generateCsrfToken(), buildCsrfCookieOptions(request));
  }
  return response;
}

export function buildPhoneCandidates(rawPhone: string): string[] {
  const trimmed = rawPhone.trim();
  const digits = trimmed.replace(/\D/g, "");
  const last10 = digits.length >= 10 ? digits.slice(-10) : digits;
  const candidates = new Set<string>();
  if (trimmed) candidates.add(trimmed);
  if (digits) candidates.add(digits);
  if (last10) {
    candidates.add(last10);
    candidates.add(`+91${last10}`);
    candidates.add(`91${last10}`);
    candidates.add(`0${last10}`);
  }
  return Array.from(candidates);
}

/**
 * Queries profiles by normalized phone candidates using indexed equality filters
 * instead of loading the entire profiles table into memory.
 */
export async function findProfileByPhone(
  rawPhone: string,
): Promise<{ id: string; email: string | null; phone: string | null } | null> {
  const cleanDigits = rawPhone.replace(/\D/g, "");
  if (cleanDigits.length < 10) return null;

  const admin = getSupabaseAdmin();
  const candidates = buildPhoneCandidates(rawPhone);
  const orFilter = candidates.map((c) => `phone.eq.${c}`).join(",");

  const { data, error } = await admin
    .from("profiles")
    .select("id, email, phone")
    .or(orFilter)
    .limit(5);

  if (error) {
    throw error;
  }
  if (!data || data.length === 0) return null;

  const targetLast10 = cleanDigits.slice(-10);
  const exact = data.find((row) => {
    const dbDigits = (row.phone || "").replace(/\D/g, "");
    return dbDigits.length >= 10 ? dbDigits.slice(-10) === targetLast10 : dbDigits === cleanDigits;
  });

  return exact || data[0];
}

/**
 * Fetches or lazily provisions a user's profile row using user-scoped client first,
 * falling back to admin client only if the trigger has not yet created it.
 */
export async function ensureUserProfile(
  supabase: SupabaseClient<MakeDatabaseCompat<Database>>,
  authUser: User,
): Promise<Profile | null> {
  const { data: existing, error: selectErr } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", authUser.id)
    .maybeSingle();

  if (existing) {
    return existing as Profile;
  }

  if (selectErr) {
    // Try admin fallback if user-scoped select had a transient or RLS issue on newly created user
    const admin = getSupabaseAdmin();
    const { data: adminProfile } = await admin
      .from("profiles")
      .select("*")
      .eq("id", authUser.id)
      .maybeSingle();
    if (adminProfile) return adminProfile as Profile;
  }

  const metadata = authUser.user_metadata || {};
  const admin = getSupabaseAdmin();
  const { data: created, error: insertErr } = await admin
    .from("profiles")
    .upsert({
      id: authUser.id,
      email: authUser.email || "",
      name:
        metadata.name ||
        metadata.full_name ||
        authUser.email?.split("@")[0] ||
        authUser.phone ||
        "User",
      phone: authUser.phone || metadata.phone || null,
      role: "customer",
    })
    .select("*")
    .maybeSingle();

  if (insertErr) {
    throw insertErr;
  }

  return (created as Profile) || null;
}

export function writeAuditLogNonBlocking(entry: {
  action: string;
  resource_type: string;
  resource_id?: string | null;
  admin_email?: string | null;
  admin_id?: string | null;
}) {
  try {
    const admin = getSupabaseAdmin();
    void Promise.resolve(
      admin.from("audit_logs").insert({
        action: entry.action,
        resource_type: entry.resource_type,
        resource_id: entry.resource_id ?? null,
        admin_email: entry.admin_email ?? null,
        admin_id: entry.admin_id ?? null,
        old_data: null,
        new_data: null,
        ip_address: null,
      }),
    ).catch(() => {
      // Audit logging must never block authentication flows
    });
  } catch {
    // Ignore missing admin key in non-configured test environments
  }
}
