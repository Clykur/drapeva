"use client";

import { useEffect, useRef } from "react";
import { motion, type MotionValue } from "framer-motion";
import type { CollectionShowcaseItem } from "./collections-data";
import { getWrappedCollectionIndex } from "./use-auto-rotate-collection";

interface CollectionSelectorProps {
  collections: readonly CollectionShowcaseItem[];
  activeIndex: number;
  progressValue: MotionValue<number>;
  reducedMotion: boolean;
  idPrefix: string;
  onHoverActivate: (index: number) => void;
  onTapActivate: (index: number) => void;
  onKeyboardActivate: (index: number) => void;
  onHoverPausedChange: (paused: boolean) => void;
  onFocusPausedChange: (paused: boolean) => void;
}

export function CollectionSelector({
  collections,
  activeIndex,
  progressValue,
  reducedMotion,
  idPrefix,
  onHoverActivate,
  onTapActivate,
  onKeyboardActivate,
  onHoverPausedChange,
  onFocusPausedChange,
}: CollectionSelectorProps) {
  const listRef = useRef<HTMLDivElement | null>(null);
  const buttonRefs = useRef<(HTMLButtonElement | null)[]>([]);

  // Keep the active selector centered in the mobile horizontal scroll row without scrolling the page vertically
  useEffect(() => {
    const container = listRef.current;
    const activeButton = buttonRefs.current[activeIndex];
    if (!container || !activeButton) return;
    if (container.scrollWidth <= container.clientWidth) return;

    const targetLeft =
      activeButton.offsetLeft - (container.clientWidth - activeButton.offsetWidth) / 2;

    container.scrollTo({
      left: Math.max(0, targetLeft),
      behavior: reducedMotion ? "auto" : "smooth",
    });
  }, [activeIndex, reducedMotion]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    let nextIndex: number | null = null;

    if (e.key === "ArrowRight" || e.key === "ArrowDown") {
      nextIndex = getWrappedCollectionIndex(index, 1, collections.length);
    } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
      nextIndex = getWrappedCollectionIndex(index, -1, collections.length);
    } else if (e.key === "Home") {
      nextIndex = 0;
    } else if (e.key === "End") {
      nextIndex = collections.length - 1;
    }

    if (nextIndex !== null) {
      e.preventDefault();
      onKeyboardActivate(nextIndex);
      buttonRefs.current[nextIndex]?.focus();
    }
  };

  return (
    <div
      ref={listRef}
      role="tablist"
      aria-label="Signature weave collections"
      className="flex flex-nowrap overflow-x-auto hide-scrollbar snap-x snap-mandatory gap-2.5 pb-1 md:grid md:grid-cols-2 lg:grid-cols-4 md:overflow-visible md:pb-0 w-full min-w-0"
      onPointerLeave={(e) => {
        if (e.pointerType !== "touch") {
          onHoverPausedChange(false);
        }
      }}
      onFocusCapture={(e) => {
        try {
          if (e.target instanceof HTMLElement && e.target.matches(":focus-visible")) {
            onFocusPausedChange(true);
          }
        } catch {
          onFocusPausedChange(true);
        }
      }}
      onBlurCapture={(e) => {
        const nextFocus = e.relatedTarget as Node | null;
        if (!e.currentTarget.contains(nextFocus)) {
          onFocusPausedChange(false);
        }
      }}
    >
      {collections.map((item, index) => {
        const isActive = index === activeIndex;
        const tabId = `${idPrefix}-tab-${item.id}`;
        const panelId = `${idPrefix}-panel`;

        return (
          <button
            key={item.id}
            ref={(el) => {
              buttonRefs.current[index] = el;
            }}
            type="button"
            role="tab"
            id={tabId}
            aria-selected={isActive}
            aria-controls={panelId}
            aria-label={`${item.indexLabel} ${item.name}`}
            tabIndex={isActive ? 0 : -1}
            onPointerEnter={(e) => {
              if (e.pointerType !== "touch") {
                onHoverActivate(index);
              }
            }}
            onClick={() => onTapActivate(index)}
            onKeyDown={(e) => handleKeyDown(e, index)}
            className={`group relative shrink-0 w-[148px] sm:w-[168px] md:w-auto snap-start flex flex-col items-start text-left min-w-0 px-3 py-3 border transition-colors duration-300 cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white ${
              isActive
                ? "bg-white/[0.08] border-white/55"
                : "bg-transparent border-white/15 hover:border-white/35 hover:bg-white/[0.03]"
            }`}
          >
            {/* Top progress track for active selector */}
            <div aria-hidden="true" className="w-full h-[2px] bg-white/15 overflow-hidden mb-2.5">
              {isActive ? (
                <motion.div
                  className="h-full w-full origin-left bg-white"
                  style={{ scaleX: reducedMotion ? 1 : progressValue }}
                />
              ) : (
                <div className="h-full w-0 bg-white/40" />
              )}
            </div>

            <span
              className={`text-[10px] font-semibold tracking-[0.2em] transition-colors duration-300 ${
                isActive ? "text-white" : "text-white/40 group-hover:text-white/75"
              }`}
            >
              {item.indexLabel}
            </span>

            <span
              className={`mt-1 block w-full text-[11px] uppercase tracking-[0.1em] font-medium leading-snug transition-colors duration-300 ${
                isActive ? "text-white" : "text-white/60 group-hover:text-white/90"
              }`}
            >
              {item.name}
            </span>
          </button>
        );
      })}
    </div>
  );
}
