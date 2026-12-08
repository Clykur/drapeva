// ============================================================
// DRAPEVA — Structured Logger (Redacts sensitive credentials & PII)
// Produces JSON log lines in production, human-readable in dev
// ============================================================

type LogLevel = "info" | "warn" | "error" | "debug";

export type BackendDiagnosticCategory =
  | "AUTH_FAILURE"
  | "SESSION_EXPIRED"
  | "TOKEN_REFRESH_FAILED"
  | "API_TIMEOUT"
  | "DB_CONNECTIVITY_FAILED"
  | "RUNTIME_ERROR"
  | "HEALTH_CHECK"
  | "SYSTEM";

interface LogContext {
  requestId?: string;
  category?: BackendDiagnosticCategory;
  userId?: string;
  orderId?: string;
  paymentId?: string;
  statusCode?: number;
  durationMs?: number;
  [key: string]: unknown;
}

const SENSITIVE_KEYS = [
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
  "email",
  "phone",
];

function isSensitiveKey(key: string): boolean {
  const lower = key.toLowerCase();
  return SENSITIVE_KEYS.some((pattern) => lower.includes(pattern));
}

function sanitize(value: unknown, depth = 0): unknown {
  if (depth > 4) return "[truncated]";
  if (value === null || value === undefined) return value;
  if (value instanceof Error) {
    return { name: value.name, message: value.message };
  }
  if (Array.isArray(value)) {
    return value.slice(0, 20).map((item) => sanitize(item, depth + 1));
  }
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = isSensitiveKey(k) ? "[REDACTED]" : sanitize(v, depth + 1);
    }
    return out;
  }
  return value;
}

function log(level: LogLevel, message: string, context: LogContext = {}) {
  const sanitized = sanitize(context) as Record<string, unknown>;
  const entry = {
    timestamp: new Date().toISOString(),
    level,
    category: (sanitized.category as BackendDiagnosticCategory) || "SYSTEM",
    message,
    ...sanitized,
  };

  const isDev = process.env.NODE_ENV !== "production";

  if (isDev) {
    const prefix = { info: "ℹ️", warn: "⚠️", error: "❌", debug: "🐛" }[level];
    const ctx = Object.keys(sanitized).length ? ` ${JSON.stringify(sanitized)}` : "";
    console[level === "debug" ? "log" : level](
      `${prefix} [${entry.timestamp}][${entry.category}] ${message}${ctx}`,
    );
  } else {
    console[level === "debug" ? "log" : level](JSON.stringify(entry));
  }
}

export const logger = {
  info: (message: string, context?: LogContext) => log("info", message, context),
  warn: (message: string, context?: LogContext) => log("warn", message, context),
  error: (message: string, context?: LogContext) => log("error", message, context),
  debug: (message: string, context?: LogContext) => log("debug", message, context),
};
