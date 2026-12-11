"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MotionConfig } from "framer-motion";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { initAuthListener } from "@/lib/auth-store";
import { useProductsStore } from "@/lib/products-store";
import { Toaster } from "sonner";
import { OfflineDetector } from "@/components/offline-detector";
import { AppErrorBoundary } from "@/components/error-boundary";
import { isTransientError } from "@/lib/fetch-with-timeout";
import { logger } from "@/lib/logger";
import MaintenancePage from "./maintenance/page";

const isMaintenanceMode = process.env.NEXT_PUBLIC_MAINTENANCE_MODE === "true";

export default function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 60 * 1000,
            refetchOnWindowFocus: false,
            retry: (failureCount, error) => {
              if (!isTransientError(error)) return false;
              return failureCount < 2;
            },
            retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 5000),
          },
          mutations: {
            retry: false,
          },
        },
      }),
  );

  const pathname = usePathname();

  useEffect(() => {
    initAuthListener();
    useProductsStore
      .getState()
      .fetchProducts()
      .catch((err) => {
        logger.warn("Initial background products prefetch failed", {
          category: "DB_CONNECTIVITY_FAILED",
          error: err,
        });
      });

    const onWindowError = (event: ErrorEvent) => {
      logger.error("Unhandled frontend runtime error", {
        category: "RUNTIME_ERROR",
        error: event.error || event.message,
        path: window.location.pathname,
      });
    };

    const onUnhandledRejection = (event: PromiseRejectionEvent) => {
      logger.error("Unhandled promise rejection", {
        category: "UNHANDLED_REJECTION",
        error: event.reason,
        path: window.location.pathname,
      });
    };

    window.addEventListener("error", onWindowError);
    window.addEventListener("unhandledrejection", onUnhandledRejection);
    return () => {
      window.removeEventListener("error", onWindowError);
      window.removeEventListener("unhandledrejection", onUnhandledRejection);
    };
  }, []);

  const isAdminPath = pathname?.startsWith("/admin");
  const isMaintenancePage = pathname === "/maintenance";

  if (isMaintenanceMode && !isAdminPath && !isMaintenancePage) {
    return (
      <QueryClientProvider client={queryClient}>
        <MaintenancePage />
        <Toaster
          position="top-right"
          closeButton
          richColors
          duration={4500}
          offset={80}
          toastOptions={{
            classNames: {
              toast: "font-sans text-sm shadow-xl",
              closeButton: "!left-1 !top-1 !right-auto",
            },
          }}
        />
      </QueryClientProvider>
    );
  }

  return (
    <QueryClientProvider client={queryClient}>
      <MotionConfig reducedMotion="user">
        <AppErrorBoundary>
          <OfflineDetector>{children}</OfflineDetector>
        </AppErrorBoundary>
      </MotionConfig>
      <Toaster
        position="top-right"
        closeButton
        richColors
        duration={4500}
        offset={80}
        toastOptions={{
          classNames: {
            toast: "font-sans text-sm shadow-xl",
            closeButton: "!left-1 !top-1 !right-auto",
          },
        }}
      />
    </QueryClientProvider>
  );
}
