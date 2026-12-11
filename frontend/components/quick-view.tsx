"use client";

import { X, ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { toast } from "sonner";
import { useShop } from "@/lib/store";
import { formatINR } from "@/lib/products";
import { useAuth } from "@/lib/auth-store";
import {
  AnimatedHeartIcon,
  LUXURY_EASE,
  MagneticWrapper,
} from "@/components/motion/motion-primitives";

export function QuickView() {
  const quickView = useShop((s) => s.quickView);
  const setQuickView = useShop((s) => s.setQuickView);
  const addToCart = useShop((s) => s.addToCart);
  const wishlist = useShop((s) => s.wishlist);
  const toggleWishlist = useShop((s) => s.toggleWishlist);
  const isAuthenticated = useAuth((s) => s.isAuthenticated());
  const router = useRouter();
  const prefersReducedMotion = Boolean(useReducedMotion());
  const [activeImageIdx, setActiveImageIdx] = useState(0);

  useEffect(() => {
    setActiveImageIdx(0);
    document.body.style.overflow = quickView ? "hidden" : "";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && quickView) {
        setQuickView(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [quickView, setQuickView]);

  const images = quickView
    ? Array.from(
        new Set([quickView.image, ...(quickView.gallery || [])].filter(Boolean) as string[]),
      )
    : [];
  const currentImage = images[activeImageIdx] || quickView?.image || "/media/placeholder-saree.jpg";
  const wished = quickView ? wishlist.includes(quickView.id) : false;

  return (
    <AnimatePresence>
      {quickView && (
        <div
          className="fixed inset-0 z-50 grid place-items-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={quickView.name}
        >
          <motion.div
            key="quickview-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.28, ease: "easeOut" }}
            className="absolute inset-0 bg-ink/50 backdrop-blur-sm"
            onClick={() => setQuickView(null)}
          />
          <motion.div
            key="quickview-panel"
            initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.94, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 12 }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.36, ease: LUXURY_EASE }}
            className="relative grid w-full max-w-4xl grid-cols-1 overflow-hidden bg-background shadow-2xl md:grid-cols-2 max-h-[92vh] border border-border/60"
          >
            <button
              type="button"
              onClick={() => setQuickView(null)}
              aria-label="Close"
              className="absolute right-3 top-3 z-20 grid h-9 w-9 place-items-center rounded-full bg-background/90 backdrop-blur hover:bg-background hover:scale-105 active:scale-95 transition-all cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="relative h-72 w-full md:h-[520px] md:aspect-[3/4] overflow-hidden bg-champagne/20">
              <AnimatePresence mode="wait" initial={false}>
                <motion.img
                  key={currentImage}
                  src={currentImage}
                  alt={quickView.name}
                  width={500}
                  height={667}
                  decoding="async"
                  initial={prefersReducedMotion ? false : { opacity: 0.2, scale: 1.04 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0.2 }}
                  transition={{ duration: prefersReducedMotion ? 0 : 0.3, ease: LUXURY_EASE }}
                  className="h-full w-full object-cover"
                />
              </AnimatePresence>

              {images.length > 1 && (
                <>
                  <button
                    type="button"
                    aria-label="Previous image"
                    onClick={() =>
                      setActiveImageIdx((prev) => (prev - 1 + images.length) % images.length)
                    }
                    className="absolute left-3 top-1/2 -translate-y-1/2 z-10 grid h-8 w-8 place-items-center rounded-full bg-background/85 backdrop-blur-sm hover:bg-background transition-all cursor-pointer"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Next image"
                    onClick={() => setActiveImageIdx((prev) => (prev + 1) % images.length)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 z-10 grid h-8 w-8 place-items-center rounded-full bg-background/85 backdrop-blur-sm hover:bg-background transition-all cursor-pointer"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                  <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-10 flex gap-1.5">
                    {images.map((_, idx) => (
                      <button
                        key={idx}
                        type="button"
                        aria-label={`View image ${idx + 1}`}
                        onClick={() => setActiveImageIdx(idx)}
                        className={`h-1.5 transition-all duration-300 cursor-pointer ${
                          idx === activeImageIdx ? "w-5 bg-background" : "w-1.5 bg-background/50"
                        }`}
                      />
                    ))}
                  </div>
                </>
              )}
            </div>

            <div className="flex flex-col overflow-y-auto p-7 md:p-10 hide-scrollbar">
              <p className="eyebrow">{quickView?.collection_id}</p>
              <h3 className="mt-2 font-display text-2xl md:text-3xl">{quickView.name}</h3>
              <div className="mt-2 flex items-baseline gap-3">
                <span className="text-lg">
                  {formatINR(quickView.sale_price || quickView.price)}
                </span>
                {quickView.sale_price && (
                  <span className="text-sm text-muted-foreground line-through">
                    {formatINR(quickView.price)}
                  </span>
                )}
              </div>
              <p className="mt-5 text-sm leading-relaxed text-muted-foreground">
                {quickView.description}
              </p>

              <div className="mt-auto pt-8 flex flex-col gap-3 sm:flex-row">
                <MagneticWrapper strength={0.14} className="flex-1">
                  <button
                    type="button"
                    onClick={() => {
                      if (!isAuthenticated) {
                        setQuickView(null);
                        router.push(
                          `/login?redirect=${encodeURIComponent(window.location.pathname + window.location.search)}&message=${encodeURIComponent("Please sign in to continue shopping.")}`,
                        );
                        return;
                      }
                      addToCart(quickView, "Free Size");
                      toast.success("Added to bag");
                      setQuickView(null);
                    }}
                    className="w-full bg-foreground py-4 text-xs font-medium tracking-[0.25em] uppercase text-background hover:bg-gold hover:text-gold-foreground transition-colors cursor-pointer"
                  >
                    Add to bag
                  </button>
                </MagneticWrapper>
                <button
                  type="button"
                  onClick={() => {
                    if (!isAuthenticated) {
                      setQuickView(null);
                      router.push(
                        `/login?redirect=${encodeURIComponent(window.location.pathname + window.location.search)}&message=${encodeURIComponent("Please sign in to continue shopping.")}`,
                      );
                      return;
                    }
                    toggleWishlist(quickView);
                  }}
                  aria-label="Wishlist"
                  className="grid place-items-center border border-border px-5 py-4 hover:border-foreground active:scale-95 transition-all cursor-pointer"
                >
                  <AnimatedHeartIcon
                    filled={wished}
                    className={`h-4 w-4 ${wished ? "fill-gold text-gold" : ""}`}
                  />
                </button>
              </div>

              <Link
                href={`/product/${quickView.slug}`}
                onClick={() => setQuickView(null)}
                className="mt-4 text-center text-xs uppercase tracking-[0.2em] text-muted-foreground hover:text-foreground transition-colors"
              >
                View full details →
              </Link>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
