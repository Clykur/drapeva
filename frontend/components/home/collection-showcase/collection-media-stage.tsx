"use client";

import { useEffect, useRef } from "react";
import { AnimatePresence, motion, type MotionValue } from "framer-motion";
import type { CollectionShowcaseItem } from "./collections-data";
import { Tilt3DCard } from "@/components/motion/motion-primitives";

interface CollectionMediaStageProps {
  collections: readonly CollectionShowcaseItem[];
  activeIndex: number;
  direction: 1 | -1;
  progressValue: MotionValue<number>;
  reducedMotion: boolean;
  onHoverChange: (hovered: boolean) => void;
  onSwipeNext?: () => void;
  onSwipePrev?: () => void;
}

const slideVariants = {
  enter: ({ dir, reducedMotion }: { dir: number; reducedMotion: boolean }) =>
    reducedMotion
      ? { opacity: 0, x: "0%", scale: 1 }
      : {
          x: dir > 0 ? "100%" : "-100%",
          scale: 1.04,
          opacity: 0.85,
        },
  center: ({ reducedMotion }: { dir: number; reducedMotion: boolean }) => ({
    x: "0%",
    scale: 1,
    opacity: 1,
    transition: {
      x: { duration: reducedMotion ? 0.01 : 0.75, ease: [0.22, 1, 0.36, 1] as const },
      scale: { duration: reducedMotion ? 0.01 : 0.9, ease: [0.22, 1, 0.36, 1] as const },
      opacity: { duration: reducedMotion ? 0.01 : 0.45, ease: "easeOut" as const },
    },
  }),
  exit: ({ dir, reducedMotion }: { dir: number; reducedMotion: boolean }) =>
    reducedMotion
      ? {
          opacity: 0,
          x: "0%",
          scale: 1,
          transition: { duration: 0.01 },
        }
      : {
          x: dir > 0 ? "-100%" : "100%",
          scale: 0.98,
          opacity: 0.75,
          transition: {
            x: { duration: 0.75, ease: [0.22, 1, 0.36, 1] as const },
            scale: { duration: 0.75, ease: [0.22, 1, 0.36, 1] as const },
            opacity: { duration: 0.55, ease: "easeIn" as const },
          },
        },
};

export function CollectionMediaStage({
  collections,
  activeIndex,
  direction,
  progressValue,
  reducedMotion,
  onHoverChange,
  onSwipeNext,
  onSwipePrev,
}: CollectionMediaStageProps) {
  const activeCollection = collections[activeIndex] ?? collections[0];
  const pointerStartXRef = useRef<number | null>(null);

  // Preload collection assets lazily when the showcase enters the viewport
  useEffect(() => {
    if (typeof window === "undefined") return;
    const preload = () => {
      collections.forEach((item) => {
        const img = new window.Image();
        img.src = item.image;
      });
    };
    const timer = window.setTimeout(preload, 1500);
    return () => window.clearTimeout(timer);
  }, [collections]);

  return (
    <Tilt3DCard
      maxTilt={4}
      hoverElevation={-2}
      pressScale={0.995}
      disabled={reducedMotion}
      className="relative w-full max-w-[520px] mx-auto lg:ml-auto lg:mr-0 min-w-0"
      onPointerEnter={(e) => {
        if (e.pointerType !== "touch") {
          onHoverChange(true);
        }
      }}
      onPointerLeave={(e) => {
        if (e.pointerType !== "touch") {
          onHoverChange(false);
        }
      }}
      onPointerDown={(e) => {
        pointerStartXRef.current = e.clientX;
      }}
      onPointerUp={(e) => {
        if (pointerStartXRef.current === null) return;
        const deltaX = e.clientX - pointerStartXRef.current;
        pointerStartXRef.current = null;
        if (Math.abs(deltaX) > 45) {
          if (deltaX < 0) onSwipeNext?.();
          else onSwipePrev?.();
        }
      }}
    >
      <div className="relative w-full aspect-square overflow-hidden bg-[#111111] border border-white/15 select-none">
        {/* Architectural monochrome corner accents */}
        <div
          aria-hidden="true"
          className="absolute top-3 left-3 w-3.5 h-3.5 border-t border-l border-white/40 z-20 pointer-events-none"
        />
        <div
          aria-hidden="true"
          className="absolute top-3 right-3 w-3.5 h-3.5 border-t border-r border-white/40 z-20 pointer-events-none"
        />
        <div
          aria-hidden="true"
          className="absolute bottom-4 left-3 w-3.5 h-3.5 border-b border-l border-white/40 z-20 pointer-events-none"
        />
        <div
          aria-hidden="true"
          className="absolute bottom-4 right-3 w-3.5 h-3.5 border-b border-r border-white/40 z-20 pointer-events-none"
        />

        {/* Single featured image with continuous horizontal rolling transition */}
        <AnimatePresence initial={false} custom={{ dir: direction, reducedMotion }} mode="sync">
          <motion.div
            key={activeCollection.id}
            custom={{ dir: direction, reducedMotion }}
            variants={slideVariants}
            initial="enter"
            animate="center"
            exit="exit"
            className="absolute inset-0 will-change-transform"
          >
            <img
              src={activeCollection.image}
              alt={`${activeCollection.name} — ${activeCollection.tagline}`}
              loading="lazy"
              decoding="async"
              width={800}
              height={800}
              className="h-full w-full object-cover object-top brightness-[0.9] contrast-[1.03]"
            />
          </motion.div>
        </AnimatePresence>

        {/* Subtle editorial gradient overlay */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-black/10 z-10 pointer-events-none"
        />

        {/* Floating editorial caption */}
        <div className="absolute bottom-5 left-5 right-5 z-20 text-left pointer-events-none">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={activeCollection.id}
              initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
              animate={reducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
              exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
              transition={{ duration: reducedMotion ? 0.01 : 0.35, ease: [0.16, 1, 0.3, 1] }}
            >
              <span className="text-[9px] sm:text-[10px] uppercase tracking-[0.26em] font-medium text-white/70 block mb-1">
                {activeCollection.indexLabel} · {activeCollection.tagline}
              </span>
              <p className="font-display text-base sm:text-xl text-white tracking-wide leading-tight uppercase font-semibold">
                {activeCollection.name}
              </p>
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Active collection bottom progress hairline */}
        <div
          aria-hidden="true"
          className="absolute bottom-0 left-0 right-0 h-[2px] bg-white/15 z-30 pointer-events-none"
        >
          <motion.div
            className="h-full w-full origin-left bg-white"
            style={{ scaleX: reducedMotion ? 1 : progressValue }}
          />
        </div>
      </div>
    </Tilt3DCard>
  );
}
