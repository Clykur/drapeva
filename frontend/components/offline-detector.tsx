"use client";

import { useState, useEffect } from "react";
import { WifiOff, RotateCcw } from "lucide-react";
import { toast } from "sonner";

/**
 * Non-destructive offline banner: keeps children mounted so user form inputs,
 * navigation state, and React Query caches are never destroyed by transient offline blips.
 */
export function OfflineDetector({ children }: { children: React.ReactNode }) {
  const [isOffline, setIsOffline] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    setIsOffline(!window.navigator.onLine);

    const handleOnline = () => {
      setIsOffline(false);
      toast.success("Connection restored. Welcome back!");
    };

    const handleOffline = () => {
      setIsOffline(true);
      toast.error("You are offline. Please check your connection.");
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  const handleRetry = () => {
    if (typeof window === "undefined") return;
    if (window.navigator.onLine) {
      setIsOffline(false);
      toast.success("Connection restored!");
    } else {
      toast.error("Still offline. Please check your connection.");
    }
  };

  return (
    <>
      {isOffline && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-4 sm:max-w-sm z-[9999] border border-gold/40 bg-background/95 backdrop-blur-md p-4 shadow-xl flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-9 w-9 shrink-0 rounded bg-gold/10 grid place-items-center text-gold border border-gold/20">
              <WifiOff className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wider text-foreground">
                You're Offline
              </p>
              <p className="text-[11px] text-muted-foreground truncate">
                Waiting for network reconnection...
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleRetry}
            className="shrink-0 inline-flex items-center gap-1.5 bg-foreground text-background px-3 py-2 text-[10px] font-semibold uppercase tracking-widest hover:bg-gold hover:text-gold-foreground transition-colors"
          >
            <RotateCcw className="h-3 w-3" />
            Retry
          </button>
        </div>
      )}
      {children}
    </>
  );
}
