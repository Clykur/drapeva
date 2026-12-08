import { ChevronLeft, ChevronRight } from "lucide-react";
import { useRef, useState, useEffect } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { ProductCard } from "@/components/product-card";
import {
  getCardEntranceMotion,
  type ProductCardEditorialVariant,
} from "@/components/home/product-section-helpers";
import type { Product } from "@/lib/types";

function ProductSkeleton() {
  return (
    <div className="animate-pulse">
      <div className="aspect-[3/4] bg-champagne/40" />
      <div className="mt-3 h-3 w-3/4 bg-champagne/60 rounded" />
      <div className="mt-2 h-3 w-1/2 bg-champagne/40 rounded" />
      <div className="mt-2 h-3 w-1/3 bg-champagne/30 rounded" />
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
  const [showLeft, setShowLeft] = useState(false);
  const [showRight, setShowRight] = useState(true);
  const prefersReducedMotion = Boolean(useReducedMotion());

  const checkScroll = () => {
    if (!scrollRef.current) return;
    const { scrollLeft, scrollWidth, clientWidth } = scrollRef.current;
    setShowLeft(scrollLeft > 0);
    setShowRight(Math.ceil(scrollLeft + clientWidth) < scrollWidth);
  };

  useEffect(() => {
    checkScroll();
    window.addEventListener("resize", checkScroll);
    return () => window.removeEventListener("resize", checkScroll);
  }, [products, loading]);

  const scroll = (direction: "left" | "right") => {
    if (!scrollRef.current) return;
    const clientWidth = scrollRef.current.clientWidth;
    const scrollAmount = direction === "left" ? -clientWidth : clientWidth;
    scrollRef.current.scrollBy({
      left: scrollAmount,
      behavior: prefersReducedMotion ? "auto" : "smooth",
    });
  };

  return (
    <div className="group/carousel relative mt-10">
      {showLeft && (
        <button
          type="button"
          onClick={() => scroll("left")}
          className="absolute -left-4 top-[35%] z-10 -translate-y-1/2 rounded-full bg-background/95 p-3 shadow-lg opacity-0 transition-all duration-300 hover:scale-110 active:scale-95 group-hover/carousel:opacity-100 hidden md:block border border-border cursor-pointer motion-reduce:transition-none"
          aria-label="Previous products"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
      )}

      <div
        ref={scrollRef}
        onScroll={checkScroll}
        className="flex gap-5 overflow-x-auto snap-x snap-mandatory hide-scrollbar pb-6 md:gap-8"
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
                  className="w-[75%] min-w-[75%] shrink-0 snap-start md:w-[calc(25%-1.5rem)] md:min-w-[calc(25%-1.5rem)]"
                >
                  <ProductCard
                    product={p}
                    editorialVariant={variant}
                    rankIndex={variant === "bestsellers" ? index : undefined}
                  />
                </motion.div>
              );
            })}
      </div>

      {showRight && (
        <button
          type="button"
          onClick={() => scroll("right")}
          className="absolute -right-4 top-[35%] z-10 -translate-y-1/2 rounded-full bg-background/95 p-3 shadow-lg opacity-0 transition-all duration-300 hover:scale-110 active:scale-95 group-hover/carousel:opacity-100 hidden md:block border border-border cursor-pointer motion-reduce:transition-none"
          aria-label="Next products"
        >
          <ChevronRight className="h-5 w-5" />
        </button>
      )}
    </div>
  );
}
