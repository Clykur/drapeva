"use client";

import Link from "next/link";
import { useRouter, usePathname } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { useAuth } from "@/lib/auth-store";
import { toast } from "sonner";
import { ChevronRight } from "lucide-react";
import { RecoveryStateCard } from "@/components/error-boundary";

interface DashboardLayoutProps {
  children: ReactNode;
  title?: string;
  subtitle?: string;
  headerAction?: ReactNode;
}

export function DashboardLayout({ children, title, subtitle, headerAction }: DashboardLayoutProps) {
  const { user, loading, status, error, retrySession, isLoggingOut } = useAuth();

  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    // Only redirect when we POSITIVELY know the user is unauthenticated (never during loading or transient error)
    if (!loading && status === "unauthenticated" && !user && !isLoggingOut) {
      toast.error("Please sign in to access your account");
      router.replace(
        `/login?redirect=${encodeURIComponent(pathname)}&message=${encodeURIComponent("Please sign in to access your account")}`,
      );
    }
  }, [loading, status, user, isLoggingOut, pathname, router]);

  if (loading || status === "initializing") {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-gold border-t-transparent" />
        <p className="text-xs uppercase tracking-widest text-muted-foreground">
          Restoring your session...
        </p>
      </div>
    );
  }

  if (status === "error") {
    return (
      <RecoveryStateCard
        title="Unable to Verify Session"
        message={
          error ||
          "We could not connect to verify your account session. Please retry or sign in again."
        }
        onRetry={() => void retrySession()}
        showLogin
      />
    );
  }

  if (!user) return null;

  return (
    <div className="min-h-[80vh] bg-background">
      <main className="container-luxe pt-4 pb-8 md:pt-6 md:pb-12">
        {/* Breadcrumb Navigation */}
        <nav className="flex items-center text-sm text-muted-foreground mb-6 overflow-x-auto whitespace-nowrap hide-scrollbar">
          <Link href="/" className="hover:text-gold transition-colors font-medium">
            Home
          </Link>
          <ChevronRight className="h-4 w-4 mx-2 opacity-50 shrink-0" />
          {pathname !== "/account" ? (
            <>
              <Link href="/account" className="hover:text-gold transition-colors font-medium">
                Your Account
              </Link>
              <ChevronRight className="h-4 w-4 mx-2 opacity-50 shrink-0" />
              <span className="text-foreground font-semibold">{title}</span>
            </>
          ) : (
            <span className="text-foreground font-semibold">Your Account</span>
          )}
        </nav>

        {title && pathname !== "/account" && (
          <div className="mb-8 flex items-start justify-between gap-4">
            <div>
              <h1 className="font-display text-3xl md:text-4xl text-ink font-semibold">{title}</h1>
              {subtitle && <p className="text-sm text-muted-foreground mt-2">{subtitle}</p>}
            </div>
            {headerAction && <div className="shrink-0">{headerAction}</div>}
          </div>
        )}

        {children}
      </main>
    </div>
  );
}
