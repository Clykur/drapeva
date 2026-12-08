import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { supabase } from "../services/supabase.js";
import { logger } from "../utils/logger.js";

const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) {
  throw new Error("JWT_SECRET environment variable is missing");
}

export const ACCESS_COOKIE_NAME = "drapeva_access_token";
export const REFRESH_COOKIE_NAME = "drapeva_refresh_token";

export interface AuthenticatedRequest extends Request {
  user?: {
    id: string;
    email: string;
    role: "CUSTOMER" | "ADMIN";
    sessionId?: string;
  };
}

function extractToken(req: AuthenticatedRequest): string | null {
  const authHeader = req.headers?.authorization;
  if (authHeader && authHeader.startsWith("Bearer ")) {
    return authHeader.split(" ")[1] || null;
  }
  const cookieToken = req.cookies?.[ACCESS_COOKIE_NAME];
  return cookieToken || null;
}

export function authenticateJWT(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const token = extractToken(req);

  if (!token) {
    return res.status(401).json({ error: "Authorization token required" });
  }

  jwt.verify(
    token,
    JWT_SECRET!,
    { audience: "drapeva-app", issuer: "drapeva-api" },
    async (err, decoded) => {
      if (err || !decoded) {
        logger.warn("Backend JWT verification failed", {
          category: err?.name === "TokenExpiredError" ? "SESSION_EXPIRED" : "AUTH_FAILURE",
        });
        return res.status(401).json({ error: "Invalid or expired token" });
      }

      const payload = decoded as {
        id: string;
        email: string;
        role: "CUSTOMER" | "ADMIN";
        sessionId?: string;
      };

      // Validate active server-side session when sessionId claim is present
      if (payload.sessionId) {
        try {
          const { data: session } = await supabase
            .from("UserSession")
            .select("isActive")
            .eq("id", payload.sessionId)
            .maybeSingle();

          if (session && session.isActive === false) {
            return res.status(401).json({ error: "Session has been revoked" });
          }
        } catch {
          // Do not fail open on critical session table outage? Keep non-blocking if table unavailable
        }
      }

      req.user = payload;
      next();
    },
  );
}

export function requireRole(roles: ("CUSTOMER" | "ADMIN")[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: "Access denied: insufficient permissions" });
    }

    next();
  };
}
