"use client";

import { useRef } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { motion, useInView, useReducedMotion } from "framer-motion";
import { ProductCarousel } from "@/components/product-carousel";
import type { Product } from "@/lib/types";

interface NewArrivalsSectionProps {
  products: Product[];
  loading: boolean;
  loadError: string | null;
  onRetry: () => void;
}

export function NewArrivalsSection({
  products,
  loading,
  loadError,
  onRetry,
}: NewArrivalsSectionProps) {
  const sectionRef = useRef<HTMLElement>(null);
  const isInView = useInView(sectionRef, { once: true, amount: 0.12 });
  const prefersReducedMotion = Boolean(useReducedMotion());

  return (
    <section
      ref={sectionRef}
      id="new-arrivals"
      className="container-luxe pb-24 md:pb-32 pt-24 border-t border-border overflow-x-clip"
    >
      <div className="relative flex flex-wrap items-end justify-between gap-4 pb-6">
        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0, y: 18 }}
          animate={isInView || prefersReducedMotion ? { opacity: 1, y: 0 } : { opacity: 0, y: 18 }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.65, ease: [0.22, 1, 0.36, 1] }}
        >
          <div className="flex items-center gap-3">
            <p className="eyebrow">Just in</p>
            {/* <motion.span
              aria-hidden="true"
              initial={prefersReducedMotion ? false : { scaleX: 0 }}
              animate={isInView || prefersReducedMotion ? { scaleX: 1 } : { scaleX: 0 }}
              transition={{
                duration: prefersReducedMotion ? 0 : 0.65,
                delay: prefersReducedMotion ? 0 : 0.1,
                ease: [0.22, 1, 0.36, 1],
              }}
              className="h-px w-8 bg-foreground/50 origin-left inline-block"
            /> */}
          </div>
          <h2 className="mt-3 font-display text-3xl md:text-4xl">New arrivals</h2>
        </motion.div>

        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0, x: 10 }}
          animate={isInView || prefersReducedMotion ? { opacity: 1, x: 0 } : { opacity: 0, x: 10 }}
          transition={{
            duration: prefersReducedMotion ? 0 : 0.6,
            delay: prefersReducedMotion ? 0 : 0.12,
            ease: [0.22, 1, 0.36, 1],
          }}
        >
          <Link
            href="/collections"
            className="group eyebrow inline-flex items-center gap-2 hover:text-foreground/75 transition-colors py-1 relative"
          >
            <span>See more</span>
            <ArrowRight
              className="h-3.5 w-3.5 transition-transform duration-300 group-hover:translate-x-1.5 motion-reduce:transition-none"
              aria-hidden="true"
            />
            <span
              aria-hidden="true"
              className="absolute bottom-0 left-0 h-px w-full bg-foreground origin-left scale-x-0 transition-transform duration-300 group-hover:scale-x-100 motion-reduce:hidden"
            />
          </Link>
        </motion.div>

        {/* Animated architectural border line */}
        <motion.div
          aria-hidden="true"
          initial={prefersReducedMotion ? false : { scaleX: 0 }}
          animate={isInView || prefersReducedMotion ? { scaleX: 1 } : { scaleX: 0 }}
          transition={{
            duration: prefersReducedMotion ? 0 : 0.8,
            ease: [0.22, 1, 0.36, 1],
          }}
          className="absolute bottom-0 left-0 right-0 h-px bg-border origin-left"
        />
      </div>

      {loadError && products.length === 0 ? (
        <div className="py-12 text-center space-y-3 border border-border bg-champagne/10 mt-6">
          <p className="text-sm text-muted-foreground">{loadError}</p>
          <button
            type="button"
            onClick={onRetry}
            className="bg-foreground text-background px-5 py-2.5 text-xs uppercase tracking-widest hover:bg-gold hover:text-gold-foreground active:scale-[0.98] transition-all cursor-pointer"
          >
            Retry Loading
          </button>
        </div>
      ) : (
        <ProductCarousel
          products={products}
          loading={loading}
          variant="new-arrivals"
          isInView={isInView || prefersReducedMotion}
        />
      )}
    </section>
  );
}

interface BestsellersSectionProps {
  products: Product[];
  loading: boolean;
}

export function BestsellersSection({ products, loading }: BestsellersSectionProps) {
  const sectionRef = useRef<HTMLElement>(null);
  const isInView = useInView(sectionRef, { once: true, amount: 0.12 });
  const prefersReducedMotion = Boolean(useReducedMotion());

  return (
    <section
      ref={sectionRef}
      id="bestsellers"
      className="container-luxe py-24 md:pb-32 border-t border-border overflow-x-clip"
    >
      <div className="relative flex flex-wrap items-end justify-between gap-4 pb-6">
        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0, y: 14, scale: 0.985 }}
          animate={
            isInView || prefersReducedMotion
              ? { opacity: 1, y: 0, scale: 1 }
              : { opacity: 0, y: 14, scale: 0.985 }
          }
          transition={{ duration: prefersReducedMotion ? 0 : 0.72, ease: [0.16, 1, 0.3, 1] }}
        >
          <div className="flex items-center gap-2.5">
            <span
              aria-hidden="true"
              className="inline-block h-1.5 w-1.5 rotate-45 bg-foreground/80"
            />
            <p className="eyebrow">Most loved</p>
          </div>
          <h2 className="mt-3 font-display text-3xl md:text-4xl">Bestsellers</h2>
        </motion.div>

        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0, x: 12 }}
          animate={isInView || prefersReducedMotion ? { opacity: 1, x: 0 } : { opacity: 0, x: 12 }}
          transition={{
            duration: prefersReducedMotion ? 0 : 0.65,
            delay: prefersReducedMotion ? 0 : 0.12,
            ease: [0.16, 1, 0.3, 1],
          }}
        >
          <Link
            href="/collections"
            className="group eyebrow inline-flex items-center gap-2 hover:text-foreground/75 transition-colors py-1 relative"
          >
            <span>View all</span>
            <ArrowRight
              className="h-3.5 w-3.5 transition-transform duration-300 group-hover:translate-x-1.5 motion-reduce:transition-none"
              aria-hidden="true"
            />
            <span
              aria-hidden="true"
              className="absolute bottom-0 left-0 h-px w-full bg-foreground origin-right scale-x-0 transition-transform duration-300 group-hover:scale-x-100 motion-reduce:hidden"
            />
          </Link>
        </motion.div>

        {/* Animated border rule */}
        <motion.div
          aria-hidden="true"
          initial={prefersReducedMotion ? false : { scaleX: 0 }}
          animate={isInView || prefersReducedMotion ? { scaleX: 1 } : { scaleX: 0 }}
          transition={{
            duration: prefersReducedMotion ? 0 : 0.85,
            ease: [0.16, 1, 0.3, 1],
          }}
          className="absolute bottom-0 left-0 right-0 h-px bg-border origin-left"
        />
      </div>

      <ProductCarousel
        products={products}
        loading={loading}
        variant="bestsellers"
        isInView={isInView || prefersReducedMotion}
      />
    </section>
  );
}
