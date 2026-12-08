// ============================================================
// DRAPEVA — Timeout-Aware Fetch & Safe Retry Utilities
// Prevents hanging API/DB requests and handles transient errors safely.
// ============================================================

import { logger } from "./logger";

export class RequestTimeoutError extends Error {
  public readonly timeoutMs: number;
  constructor(timeoutMs: number, url?: string) {
    super(`Request timed out after ${timeoutMs}ms${url ? ` (${url})` : ""}`);
    this.name = "RequestTimeoutError";
    this.timeoutMs = timeoutMs;
  }
}

/**
 * Checks whether an error or HTTP status represents a transient infrastructure issue
 * (network drop, timeout, 502/503/504, Supabase AuthRetryableFetchError) vs a permanent auth/client error.
 */
export function isTransientError(err: unknown, status?: number): boolean {
  if (typeof status === "number" && (status === 408 || status === 429 || status >= 500)) {
    return true;
  }
  if (!err || typeof err !== "object") return false;
  const e = err as { name?: string; message?: string; status?: number; code?: string };
  if (typeof e.status === "number" && (e.status === 0 || e.status === 408 || e.status >= 500)) {
    return true;
  }
  const name = (e.name || "").toLowerCase();
  const msg = (e.message || "").toLowerCase();
  return (
    name === "aborterror" ||
    name === "requesttimeouterror" ||
    name === "authretryablefetcherror" ||
    msg.includes("fetch failed") ||
    msg.includes("network") ||
    msg.includes("timed out") ||
    msg.includes("timeout") ||
    msg.includes("econnreset") ||
    msg.includes("econnrefused") ||
    msg.includes("enotfound")
  );
}

/**
 * Wraps `fetch` with an AbortController timeout while preserving any caller-supplied AbortSignal.
 */
export function createFetchWithTimeout(defaultTimeoutMs = 12000): typeof fetch {
  return async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const controller = new AbortController();
    const callerSignal = init?.signal;

    const onCallerAbort = () => controller.abort(callerSignal?.reason);
    if (callerSignal) {
      if (callerSignal.aborted) {
        controller.abort(callerSignal.reason);
      } else {
        callerSignal.addEventListener("abort", onCallerAbort, { once: true });
      }
    }

    const timer = setTimeout(() => {
      controller.abort(new RequestTimeoutError(defaultTimeoutMs));
    }, defaultTimeoutMs);

    try {
      return await fetch(input, {
        ...init,
        signal: controller.signal,
      });
    } catch (err) {
      if (controller.signal.aborted && !callerSignal?.aborted) {
        const urlLabel =
          typeof input === "string"
            ? input.split("?")[0]
            : input instanceof URL
              ? input.pathname
              : "";
        logger.warn("Outgoing fetch timed out", {
          category: "API_TIMEOUT",
          timeoutMs: defaultTimeoutMs,
          path: urlLabel,
        });
        throw new RequestTimeoutError(defaultTimeoutMs, urlLabel);
      }
      throw err;
    } finally {
      clearTimeout(timer);
      if (callerSignal) {
        callerSignal.removeEventListener("abort", onCallerAbort);
      }
    }
  };
}

export async function fetchWithTimeout(
  input: RequestInfo | URL,
  init?: RequestInit & { timeoutMs?: number },
): Promise<Response> {
  const { timeoutMs = 12000, ...rest } = init || {};
  const fn = createFetchWithTimeout(timeoutMs);
  return fn(input, rest);
}

/**
 * Retries ONLY safe/idempotent operations on transient network or 5xx errors.
 */
export async function retryIdempotent<T>(
  operation: () => Promise<T>,
  options: {
    maxRetries?: number;
    baseDelayMs?: number;
    shouldRetry?: (err: unknown) => boolean;
  } = {},
): Promise<T> {
  const {
    maxRetries = 2,
    baseDelayMs = 300,
    shouldRetry = (err) => isTransientError(err),
  } = options;

  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await operation();
    } catch (err) {
      lastError = err;
      if (attempt >= maxRetries || !shouldRetry(err)) {
        throw err;
      }
      const delay = baseDelayMs * Math.pow(2, attempt);
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
  throw lastError;
}
