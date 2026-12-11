"use client";

import { useState, useRef } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { LUXURY_EASE } from "@/components/motion/motion-primitives";

type ProductZoomProps = {
  src: string;
  alt: string;
};

export function ProductZoom({ src, alt }: ProductZoomProps) {
  const [zoom, setZoom] = useState(false);
  const [position, setPosition] = useState({ x: 50, y: 50 });
  const containerRef = useRef<HTMLDivElement>(null);
  const prefersReducedMotion = Boolean(useReducedMotion());

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!containerRef.current) return;
    const { left, top, width, height } = containerRef.current.getBoundingClientRect();
    const x = ((e.clientX - left) / width) * 100;
    const y = ((e.clientY - top) / height) * 100;
    setPosition({ x, y });
  };

  return (
    <div
      ref={containerRef}
      onMouseEnter={() => setZoom(true)}
      onMouseLeave={() => setZoom(false)}
      onMouseMove={handleMouseMove}
      className="relative aspect-[3/4] w-full overflow-hidden bg-champagne/40 cursor-zoom-in border border-border"
    >
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={src}
          initial={prefersReducedMotion ? false : { opacity: 0.25, scale: 1.03 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0.2, scale: 0.98 }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.35, ease: LUXURY_EASE }}
          className="h-full w-full"
        >
          <img
            src={src}
            alt={alt}
            width={600}
            height={800}
            decoding="async"
            className={`h-full w-full object-cover transition-transform duration-200 ${zoom ? "scale-150" : "scale-100"}`}
            style={zoom ? { transformOrigin: `${position.x}% ${position.y}%` } : undefined}
          />
        </motion.div>
      </AnimatePresence>

      {/* Visual Instruction Badge */}
      <span
        className={`pointer-events-none absolute bottom-4 right-4 bg-ink/75 text-background px-3 py-1.5 text-[9px] uppercase tracking-wider font-semibold transition-opacity duration-300 ${
          zoom ? "opacity-0" : "opacity-100"
        }`}
      >
        Hover to Zoom
      </span>
    </div>
  );
}
