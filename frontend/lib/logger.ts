// ============================================================
// DRAPEVA — Structured Diagnostic Logger (Client & Server Safe)
// Never logs passwords, access tokens, refresh tokens, session IDs, or secrets.
// ============================================================

export type DiagnosticCategory =
  | "AUTH_FAILURE"
  | "SESSION_EXPIRED"
  | "TOKEN_REFRESH_FAILED"
  | "API_TIMEOUT"
  | "DB_CONNECTIVITY_FAILED"
  | "RUNTIME_ERROR"
  | "HYDRATION_ERROR"
  | "UNHANDLED_REJECTION"
  | "SECURITY_VIOLATION"
  | "HEALTH_CHECK"
  | "SYSTEM";

export type LogLevel = "info" | "warn" | "error" | "debug";

export interface LogContext {
  requestId?: string;
  category?: DiagnosticCategory;
  statusCode?: number;
  durationMs?: number;
  path?: string;
  [key: string]: unknown;
}

const SENSITIVE_KEY_PATTERNS = [
  "password",
  "token",
  "secret",
  "authorization",
  "cookie",
  "sessionid",
  "session_id",
  "apikey",
  "api_key",
  "signature",
  "phone",
  "email",
];

function isSensitiveKey(key: string): boolean {
  const lower = key.toLowerCase();
  return SENSITIVE_KEY_PATTERNS.some((pattern) => lower.includes(pattern));
}

export function sanitizeLogValue(value: unknown, depth = 0): unknown {
  if (depth > 4) return "[truncated]";
  if (value === null || value === undefined) return value;
  if (value instanceof Error) {
    return {
      name: value.name,
      message: value.message,
    };
  }
  if (Array.isArray(value)) {
    return value.slice(0, 20).map((item) => sanitizeLogValue(item, depth + 1));
  }
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (isSensitiveKey(k)) {
        out[k] = "[REDACTED]";
      } else {
        out[k] = sanitizeLogValue(v, depth + 1);
      }
    }
    return out;
  }
  if (typeof value === "string" && value.length > 500) {
    return `${value.slice(0, 500)}...[truncated]`;
  }
  return value;
}

export function createRequestId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `req-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function emit(level: LogLevel, message: string, context: LogContext = {}) {
  const sanitized = sanitizeLogValue(context) as Record<string, unknown>;
  const entry = {
    timestamp: new Date().toISOString(),
    level,
    requestId: (sanitized.requestId as string) || createRequestId(),
    category: (sanitized.category as DiagnosticCategory) || "SYSTEM",
    message,
    ...sanitized,
  };

  const isProd = process.env.NODE_ENV === "production";
  const consoleFn =
    level === "error"
      ? console.error
      : level === "warn"
        ? console.warn
        : level === "debug"
          ? console.debug
          : console.info;

  if (isProd) {
    consoleFn(JSON.stringify(entry));
  } else {
    consoleFn(`[${entry.level.toUpperCase()}][${entry.category}] ${message}`, entry);
  }
}

export const logger = {
  info: (message: string, context?: LogContext) => emit("info", message, context),
  warn: (message: string, context?: LogContext) => emit("warn", message, context),
  error: (message: string, context?: LogContext) => emit("error", message, context),
  debug: (message: string, context?: LogContext) => emit("debug", message, context),
};
