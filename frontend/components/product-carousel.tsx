"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useRef, useState, useEffect, useCallback } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { ProductCard } from "@/components/product-card";
import {
  getCardEntranceMotion,
  type ProductCardEditorialVariant,
} from "@/components/home/product-section-helpers";
import type { Product } from "@/lib/types";
import { MagneticWrapper } from "@/components/motion/motion-primitives";

function ProductSkeleton() {
  return (
    <div className="space-y-3">
      <div className="aspect-[3/4] bg-champagne/40 animate-shimmer" />
      <div className="h-3 w-3/4 bg-champagne/60 rounded animate-shimmer" />
      <div className="h-3 w-1/2 bg-champagne/40 rounded animate-shimmer" />
      <div className="h-3 w-1/3 bg-champagne/30 rounded animate-shimmer" />
    </div>
  );
}

interface ProductCarouselProps {
  products: Product[];
  loading: boolean;
  variant?: ProductCardEditorialVariant;
  isInView?: boolean;
}

export function ProductCarousel({
  products,
  loading,
  variant = "default",
  isInView = true,
}: ProductCarouselProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const itemInnerRefs = useRef<(HTMLDivElement | null)[]>([]);
  const progressBarRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number | null>(null);
  const [showLeft, setShowLeft] = useState(false);
  const [showRight, setShowRight] = useState(true);
  const [hasOverflow, setHasOverflow] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const prefersReducedMotion = Boolean(useReducedMotion());

  // Pointer drag state with natural momentum
  const dragStateRef = useRef({
    active: false,
    startX: 0,
    startScrollLeft: 0,
    lastX: 0,
    lastTime: 0,
    velocity: 0,
    moved: false,
  });

  const updateCurveAndScrollState = useCallback(() => {
    const container = scrollRef.current;
    if (!container) return;

    const { scrollLeft, scrollWidth, clientWidth } = container;
    const maxScroll = Math.max(0, scrollWidth - clientWidth);
    setShowLeft(scrollLeft > 4);
    setShowRight(Math.ceil(scrollLeft + clientWidth) < scrollWidth - 4);
    setHasOverflow(maxScroll > 8);

    if (progressBarRef.current && maxScroll > 0) {
      const ratio = Math.min(1, Math.max(0, scrollLeft / maxScroll));
      progressBarRef.current.style.transform = `scaleX(${Math.max(0.15, ratio)})`;
    }

    if (prefersReducedMotion || !isInView) {
      itemInnerRefs.current.forEach((el) => {
        if (!el) return;
        el.style.transform = "";
        el.style.opacity = "";
      });
      return;
    }

    const containerRect = container.getBoundingClientRect();
    const containerCenter = containerRect.left + containerRect.width / 2;
    const halfWidth = Math.max(1, containerRect.width / 2);

    itemInnerRefs.current.forEach((el) => {
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const itemCenter = rect.left + rect.width / 2;
      // Normalized distance from center (-1 at left edge, 0 at center, +1 at right edge)
      const norm = Math.max(-1.25, Math.min(1.25, (itemCenter - containerCenter) / halfWidth));
      const absNorm = Math.abs(norm);

      // Center items get full prominence; outer items curve gently in 3D space
      const rotateY = -norm * 7.5;
      const scale = 1 - Math.min(0.065, absNorm * 0.048);
      const translateZ = -Math.min(28, absNorm * 20);
      const opacity = 1 - Math.min(0.22, Math.max(0, absNorm - 0.55) * 0.3);

      el.style.transform = `perspective(1200px) translateZ(${translateZ.toFixed(1)}px) rotateY(${rotateY.toFixed(2)}deg) scale(${scale.toFixed(4)})`;
      el.style.opacity = opacity.toFixed(3);
    });
  }, [isInView, prefersReducedMotion]);

  const scheduleUpdate = useCallback(() => {
    if (rafRef.current !== null) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = null;
      updateCurveAndScrollState();
    });
  }, [updateCurveAndScrollState]);

  useEffect(() => {
    scheduleUpdate();
    window.addEventListener("resize", scheduleUpdate);
    return () => {
      window.removeEventListener("resize", scheduleUpdate);
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [products, loading, scheduleUpdate]);

  const scroll = (direction: "left" | "right") => {
    if (!scrollRef.current) return;
    const clientWidth = scrollRef.current.clientWidth;
    const scrollAmount = direction === "left" ? -clientWidth * 0.85 : clientWidth * 0.85;
    scrollRef.current.scrollBy({
      left: scrollAmount,
      behavior: prefersReducedMotion ? "auto" : "smooth",
    });
  };

  // Mouse drag-to-scroll with smooth inertia & snap recovery
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse" || e.button !== 0 || !scrollRef.current) return;
    // Do not hijack button clicks inside cards
    if ((e.target as HTMLElement).closest("button")) return;

    dragStateRef.current = {
      active: true,
      startX: e.clientX,
      startScrollLeft: scrollRef.current.scrollLeft,
      lastX: e.clientX,
      lastTime: performance.now(),
      velocity: 0,
      moved: false,
    };
    scrollRef.current.style.scrollSnapType = "none";
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const state = dragStateRef.current;
    if (!state.active || !scrollRef.current) return;

    const dx = e.clientX - state.startX;
    if (Math.abs(dx) > 5 && !state.moved) {
      state.moved = true;
      setIsDragging(true);
    }

    if (state.moved) {
      const now = performance.now();
      const dt = Math.max(1, now - state.lastTime);
      state.velocity = (e.clientX - state.lastX) / dt;
      state.lastX = e.clientX;
      state.lastTime = now;
      scrollRef.current.scrollLeft = state.startScrollLeft - dx;
    }
  };

  const endDrag = () => {
    const state = dragStateRef.current;
    if (!state.active || !scrollRef.current) return;
    const container = scrollRef.current;
    const wasMoved = state.moved;
    const velocity = state.velocity;
    state.active = false;

    if (wasMoved && Math.abs(velocity) > 0.15) {
      const momentumOffset = -velocity * 180;
      container.scrollBy({
        left: momentumOffset,
        behavior: prefersReducedMotion ? "auto" : "smooth",
      });
    }

    window.setTimeout(() => {
      if (scrollRef.current) {
        scrollRef.current.style.scrollSnapType = "";
      }
      state.moved = false;
      setIsDragging(false);
    }, 120);
  };

  return (
    <div className="group/carousel relative mt-10">
      {showLeft && (
        <div className="absolute -left-4 top-[35%] z-20 -translate-y-1/2 hidden md:block">
          <MagneticWrapper strength={0.25}>
            <button
              type="button"
              onClick={() => scroll("left")}
              className="rounded-full bg-background/95 backdrop-blur-sm p-3 shadow-lg opacity-0 transition-all duration-300 hover:scale-110 hover:bg-foreground hover:text-background active:scale-95 group-hover/carousel:opacity-100 border border-border cursor-pointer motion-reduce:transition-none"
              aria-label="Previous products"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
          </MagneticWrapper>
        </div>
      )}

      <div
        ref={scrollRef}
        onScroll={scheduleUpdate}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={endDrag}
        onPointerLeave={endDrag}
        onPointerCancel={endDrag}
        onClickCapture={(e) => {
          if (dragStateRef.current.moved) {
            e.preventDefault();
            e.stopPropagation();
          }
        }}
        className={`flex gap-5 overflow-x-auto snap-x snap-mandatory hide-scrollbar pb-6 pt-2 md:gap-8 ${
          isDragging ? "cursor-grabbing select-none" : "md:cursor-grab"
        }`}
        style={{ scrollbarWidth: "none", msOverflowStyle: "none" }}
      >
        {loading
          ? Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="w-[75%] min-w-[75%] shrink-0 snap-start md:w-[calc(25%-1.5rem)] md:min-w-[calc(25%-1.5rem)]"
              >
                <ProductSkeleton />
              </div>
            ))
          : products.map((p, index) => {
              const motionConfig = getCardEntranceMotion(
                variant,
                index,
                isInView,
                prefersReducedMotion,
              );

              return (
                <motion.div
                  key={p.id}
                  initial={motionConfig.initial}
                  animate={motionConfig.animate}
                  transition={motionConfig.transition}
                  className="w-[75%] min-w-[75%] shrink-0 snap-center md:snap-start md:w-[calc(25%-1.5rem)] md:min-w-[calc(25%-1.5rem)]"
                >
                  <div
                    ref={(el) => {
                      itemInnerRefs.current[index] = el;
                    }}
                    className="h-full will-change-transform transition-opacity duration-200"
                  >
                    <ProductCard
                      product={p}
                      editorialVariant={variant}
                      rankIndex={variant === "bestsellers" ? index : undefined}
                    />
                  </div>
                </motion.div>
              );
            })}
      </div>

      {showRight && (
        <div className="absolute -right-4 top-[35%] z-20 -translate-y-1/2 hidden md:block">
          <MagneticWrapper strength={0.25}>
            <button
              type="button"
              onClick={() => scroll("right")}
              className="rounded-full bg-background/95 backdrop-blur-sm p-3 shadow-lg opacity-0 transition-all duration-300 hover:scale-110 hover:bg-foreground hover:text-background active:scale-95 group-hover/carousel:opacity-100 border border-border cursor-pointer motion-reduce:transition-none"
              aria-label="Next products"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </MagneticWrapper>
        </div>
      )}

      {/* Subtle architectural carousel scroll progress hairline */}
      {!loading && hasOverflow && (
        <div
          aria-hidden="true"
          className="mt-2 h-[1.5px] w-full max-w-[180px] mx-auto bg-border/60 overflow-hidden"
        >
          <div
            ref={progressBarRef}
            className="h-full w-full bg-foreground/80 origin-left transition-transform duration-150 ease-out"
            style={{ transform: "scaleX(0.15)" }}
          />
        </div>
      )}
    </div>
  );
}
