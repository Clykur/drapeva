// ============================================================
// DRAPEVA — Single-Flight Deduplication Helper
// Prevents concurrent token refresh / session restore storms
// from invalidating rotating refresh tokens.
// ============================================================

const inFlightOperations = new Map<string, Promise<unknown>>();

export async function dedupeInFlight<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const existing = inFlightOperations.get(key);
  if (existing) {
    return existing as Promise<T>;
  }

  const promise = fn().finally(() => {
    if (inFlightOperations.get(key) === promise) {
      inFlightOperations.delete(key);
    }
  });

  inFlightOperations.set(key, promise);
  return promise;
}

export async function hashCookieFingerprint(input: string): Promise<string> {
  if (!input) return "anon";
  if (typeof crypto !== "undefined" && crypto.subtle) {
    const encoded = new TextEncoder().encode(input);
    const digest = await crypto.subtle.digest("SHA-256", encoded);
    return Array.from(new Uint8Array(digest))
      .slice(0, 12)
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }
  return `len-${input.length}`;
}
