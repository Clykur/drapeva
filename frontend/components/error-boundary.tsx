"use client";

import React from "react";
import Link from "next/link";
import { AlertCircle, RotateCcw, LogIn } from "lucide-react";
import { logger } from "@/lib/logger";

interface ErrorBoundaryProps {
  children: React.ReactNode;
  fallbackTitle?: string;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class AppErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: "" };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || "An unexpected error occurred while rendering this section.",
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    const isHydration =
      error.message?.toLowerCase().includes("hydration") ||
      error.message?.includes("Minified React error #418") ||
      error.message?.includes("Minified React error #423") ||
      error.message?.includes("Minified React error #425");

    logger.error("React ErrorBoundary caught rendering failure", {
      category: isHydration ? "HYDRATION_ERROR" : "RUNTIME_ERROR",
      error,
      componentStack: info.componentStack?.slice(0, 500),
    });
  }

  render() {
    if (this.state.hasError) {
      return (
        <RecoveryStateCard
          title={this.props.fallbackTitle || "Unable to Display Content"}
          message={this.state.message}
          onRetry={() => {
            this.setState({ hasError: false, message: "" });
          }}
        />
      );
    }
    return this.props.children;
  }
}

export function RecoveryStateCard({
  title = "Something Went Wrong",
  message = "We encountered a temporary issue loading this view. Please try again.",
  onRetry,
  showLogin = false,
}: {
  title?: string;
  message?: string;
  onRetry?: () => void;
  showLogin?: boolean;
}) {
  return (
    <div className="min-h-[55vh] flex items-center justify-center px-6 py-12">
      <div className="max-w-md w-full border border-border bg-champagne/10 p-8 text-center space-y-5 shadow-sm">
        <div className="h-12 w-12 mx-auto rounded-full bg-destructive/10 text-destructive grid place-items-center border border-destructive/20">
          <AlertCircle className="h-6 w-6" />
        </div>
        <div className="space-y-2">
          <h2 className="font-display text-2xl text-ink font-semibold">{title}</h2>
          <p className="text-sm text-muted-foreground leading-relaxed">{message}</p>
        </div>
        <div className="flex flex-col sm:flex-row gap-3 pt-2 justify-center">
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex items-center justify-center gap-2 bg-foreground text-background px-5 py-3 text-xs font-semibold uppercase tracking-widest hover:bg-gold hover:text-gold-foreground transition-colors"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Retry
            </button>
          )}
          {showLogin ? (
            <Link
              href="/login"
              className="inline-flex items-center justify-center gap-2 border border-border bg-background px-5 py-3 text-xs font-semibold uppercase tracking-widest hover:border-gold hover:text-gold transition-colors"
            >
              <LogIn className="h-3.5 w-3.5" />
              Sign In
            </Link>
          ) : (
            <Link
              href="/"
              className="inline-flex items-center justify-center border border-border bg-background px-5 py-3 text-xs font-semibold uppercase tracking-widest hover:border-gold hover:text-gold transition-colors"
            >
              Go Home
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
