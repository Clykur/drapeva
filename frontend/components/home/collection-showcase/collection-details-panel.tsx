"use client";

import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import type { CollectionShowcaseItem } from "./collections-data";

interface CollectionDetailsPanelProps {
  collection: CollectionShowcaseItem;
  activeIndex: number;
  totalCount: number;
  direction: 1 | -1;
  reducedMotion: boolean;
  panelId: string;
  labelledById: string;
}

export function CollectionDetailsPanel({
  collection,
  activeIndex,
  totalCount,
  direction,
  reducedMotion,
  panelId,
  labelledById,
}: CollectionDetailsPanelProps) {
  const enterOffset = reducedMotion ? 0 : direction * 12;
  const exitOffset = reducedMotion ? 0 : direction * -8;
  const baseDuration = reducedMotion ? 0.01 : 0.38;

  return (
    <div
      id={panelId}
      role="tabpanel"
      aria-labelledby={labelledById}
      className="relative w-full min-w-0 min-h-[240px] sm:min-h-[250px] flex flex-col justify-center"
    >
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={collection.id}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{
            opacity: 0,
            y: exitOffset,
            transition: { duration: reducedMotion ? 0.01 : 0.16 },
          }}
          className="space-y-4 sm:space-y-5 w-full"
        >
          {/* Editorial index & tagline */}
          <motion.div
            initial={{ opacity: 0, y: enterOffset }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: baseDuration, ease: [0.16, 1, 0.3, 1], delay: 0 }}
            className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] sm:text-xs uppercase tracking-[0.25em]"
          >
            <span className="font-semibold text-white">
              {String(activeIndex + 1).padStart(2, "0")} / {String(totalCount).padStart(2, "0")}
            </span>
            <span aria-hidden="true" className="text-white/25">
              —
            </span>
            <span className="text-white/60 font-medium">{collection.tagline}</span>
          </motion.div>

          {/* Collection Title */}
          <motion.h3
            initial={{ opacity: 0, y: enterOffset }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              duration: baseDuration,
              ease: [0.16, 1, 0.3, 1],
              delay: reducedMotion ? 0 : 0.05,
            }}
            className="font-display text-2xl sm:text-3xl lg:text-4xl text-white tracking-tight leading-[1.1]"
          >
            {collection.name}
          </motion.h3>

          {/* Collection Description */}
          <motion.p
            initial={{ opacity: 0, y: enterOffset }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              duration: baseDuration,
              ease: [0.16, 1, 0.3, 1],
              delay: reducedMotion ? 0 : 0.1,
            }}
            className="text-sm sm:text-[15px] text-white/75 leading-relaxed max-w-xl font-light"
          >
            {collection.description}
          </motion.p>

          {/* Tactile Feel & Occasion Specifications */}
          <motion.dl
            initial={{ opacity: 0, y: enterOffset }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              duration: baseDuration,
              ease: [0.16, 1, 0.3, 1],
              delay: reducedMotion ? 0 : 0.15,
            }}
            className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6 border-t border-white/15 pt-4 w-full max-w-xl"
          >
            <div>
              <dt className="text-[10px] uppercase tracking-[0.22em] text-white/45 mb-1">
                Tactile Feel
              </dt>
              <dd className="text-xs sm:text-sm font-medium text-white/95">{collection.feel}</dd>
            </div>
            <div>
              <dt className="text-[10px] uppercase tracking-[0.22em] text-white/45 mb-1">
                Occasion
              </dt>
              <dd className="text-xs sm:text-sm font-medium text-white/95">
                {collection.occasion}
              </dd>
            </div>
          </motion.dl>

          {/* Editorial Link */}
          <motion.div
            initial={{ opacity: 0, y: enterOffset }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              duration: baseDuration,
              ease: [0.16, 1, 0.3, 1],
              delay: reducedMotion ? 0 : 0.19,
            }}
            className="pt-1"
          >
            <Link
              href={collection.href}
              className="group inline-flex items-center gap-2.5 text-[11px] uppercase tracking-[0.22em] font-semibold text-white hover:text-white/75 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white py-1 border-b border-white/30 hover:border-white"
            >
              <span>Explore {collection.name}</span>
              <ArrowRight
                className="w-3.5 h-3.5 transition-transform duration-300 group-hover:translate-x-1"
                aria-hidden="true"
              />
            </Link>
          </motion.div>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
