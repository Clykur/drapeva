"use client";

import { useId, useRef } from "react";
import { useReducedMotion } from "framer-motion";
import { Pause, Play } from "lucide-react";
import {
  COLLECTION_AUTOPLAY_MS,
  COLLECTION_INTERACTION_RESUME_MS,
  SIGNATURE_COLLECTIONS,
} from "./collection-showcase/collections-data";
import { CollectionMediaStage } from "./collection-showcase/collection-media-stage";
import { CollectionDetailsPanel } from "./collection-showcase/collection-details-panel";
import { CollectionSelector } from "./collection-showcase/collection-selector";
import {
  getWrappedCollectionIndex,
  useAutoRotateCollection,
} from "./collection-showcase/use-auto-rotate-collection";

export function FabricDiscovery() {
  const sectionRef = useRef<HTMLElement>(null);
  const idPrefix = useId();
  const prefersReducedMotion = Boolean(useReducedMotion());

  const {
    activeIndex,
    direction,
    isPaused,
    isUserPaused,
    progressValue,
    activateByHover,
    activateByTap,
    activateByKeyboard,
    setSelectorHovered,
    setStageHovered,
    setFocusPaused,
    toggleUserPaused,
  } = useAutoRotateCollection({
    itemCount: SIGNATURE_COLLECTIONS.length,
    intervalMs: COLLECTION_AUTOPLAY_MS,
    resumeDelayMs: COLLECTION_INTERACTION_RESUME_MS,
    reducedMotion: prefersReducedMotion,
    containerRef: sectionRef,
  });

  const activeCollection = SIGNATURE_COLLECTIONS[activeIndex] ?? SIGNATURE_COLLECTIONS[0];
  const panelId = `${idPrefix}-panel`;
  const activeTabId = `${idPrefix}-tab-${activeCollection.id}`;

  return (
    <section
      ref={sectionRef}
      id="fabric-heritage"
      aria-roledescription="interactive collection showcase"
      aria-label="Discover Our Collection Signature Weaves"
      className="relative w-full bg-[#0a0a0a] text-white overflow-x-clip py-16 sm:py-20 md:py-24 lg:py-28 border-y border-white/10"
    >
      {/* Subtle architectural grid & monochrome editorial glow */}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-[linear-gradient(to_right,#141414_1px,transparent_1px),linear-gradient(to_bottom,#141414_1px,transparent_1px)] bg-[size:3rem_3rem] md:bg-[size:4rem_4rem] [mask-image:radial-gradient(ellipse_65%_55%_at_50%_50%,#000_65%,transparent_100%)] opacity-30 pointer-events-none"
      />
      <div
        aria-hidden="true"
        className="absolute top-1/3 right-1/4 w-[320px] sm:w-[460px] h-[320px] sm:h-[460px] bg-white/[0.03] rounded-full blur-[140px] pointer-events-none"
      />

      <div className="container-luxe relative z-10">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 sm:gap-8 lg:gap-x-14 lg:gap-y-7 items-center">
          {/* Editorial Header: Top on Mobile & Tablet, Left Column Top on Desktop */}
          <div className="md:col-span-12 lg:col-span-6 lg:col-start-1 lg:row-start-1 flex items-end justify-between gap-4 border-b border-white/15 pb-4 sm:pb-5 min-w-0">
            <div className="min-w-0">
              <span className="text-[10px] sm:text-xs uppercase tracking-[0.28em] text-white/60 font-semibold block mb-2">
                Fabric Heritage Guide
              </span>
              <h2 className="font-display text-2xl sm:text-3xl lg:text-4xl tracking-tight text-white leading-[1.08]">
                Discover Our Collection{" "}
                <span className="font-serif italic font-light text-white/85 block sm:inline lg:block xl:inline">
                  Signature Weaves
                </span>
              </h2>
            </div>

            {/* Subtle Autoplay Pause / Resume Control */}
            <button
              type="button"
              onClick={toggleUserPaused}
              aria-pressed={isUserPaused}
              aria-label={isUserPaused ? "Resume collection rotation" : "Pause collection rotation"}
              title={isUserPaused ? "Resume rotation" : "Pause rotation"}
              className="shrink-0 inline-flex items-center gap-2 px-3 py-2 border border-white/20 bg-white/[0.03] hover:border-white/50 hover:bg-white/[0.08] transition-colors text-[10px] uppercase tracking-[0.2em] text-white/80 hover:text-white cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white"
            >
              {isUserPaused ? (
                <>
                  <Play className="w-3 h-3 text-white" aria-hidden="true" />
                  <span className="hidden sm:inline">Play</span>
                </>
              ) : (
                <>
                  <Pause
                    className={`w-3 h-3 ${isPaused ? "text-white/45" : "text-white"}`}
                    aria-hidden="true"
                  />
                  <span className="hidden sm:inline">{isPaused ? "Paused" : "Auto"}</span>
                </>
              )}
            </button>
          </div>

          {/* Featured Rolling Image: Below header on Mobile, Right Column on Tablet & Desktop */}
          <div className="md:col-span-6 md:col-start-7 md:row-start-2 md:row-span-2 lg:col-span-6 lg:col-start-7 lg:row-start-1 lg:row-span-3 min-w-0">
            <CollectionMediaStage
              collections={SIGNATURE_COLLECTIONS}
              activeIndex={activeIndex}
              direction={direction}
              progressValue={progressValue}
              reducedMotion={prefersReducedMotion}
              onHoverChange={setStageHovered}
              onSwipeNext={() =>
                activateByTap(
                  getWrappedCollectionIndex(activeIndex, 1, SIGNATURE_COLLECTIONS.length),
                )
              }
              onSwipePrev={() =>
                activateByTap(
                  getWrappedCollectionIndex(activeIndex, -1, SIGNATURE_COLLECTIONS.length),
                )
              }
            />
          </div>

          {/* Collection Information: Stacked under image on Mobile, Left Column on Tablet & Desktop */}
          <div className="md:col-span-6 md:col-start-1 md:row-start-2 lg:col-span-6 lg:col-start-1 lg:row-start-2 min-w-0">
            <CollectionDetailsPanel
              collection={activeCollection}
              activeIndex={activeIndex}
              totalCount={SIGNATURE_COLLECTIONS.length}
              direction={direction}
              reducedMotion={prefersReducedMotion}
              panelId={panelId}
              labelledById={activeTabId}
            />
          </div>

          {/* Collection Selectors: Horizontally scrollable row on Mobile, Left Column Bottom on Tablet & Desktop */}
          <div className="md:col-span-6 md:col-start-1 md:row-start-3 lg:col-span-6 lg:col-start-1 lg:row-start-3 min-w-0 pt-2">
            <CollectionSelector
              collections={SIGNATURE_COLLECTIONS}
              activeIndex={activeIndex}
              progressValue={progressValue}
              reducedMotion={prefersReducedMotion}
              idPrefix={idPrefix}
              onHoverActivate={activateByHover}
              onTapActivate={activateByTap}
              onKeyboardActivate={activateByKeyboard}
              onHoverPausedChange={setSelectorHovered}
              onFocusPausedChange={setFocusPaused}
            />
          </div>
        </div>
      </div>
    </section>
  );
}
