"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useMotionValue, type MotionValue } from "framer-motion";
import { COLLECTION_AUTOPLAY_MS, COLLECTION_INTERACTION_RESUME_MS } from "./collections-data";

export interface PauseSignals {
  isUserPaused: boolean;
  isSelectorHovered: boolean;
  isStageHovered: boolean;
  isFocusPaused: boolean;
  isInteractionCooldown: boolean;
  isInView: boolean;
  isDocumentHidden: boolean;
}

export function shouldPauseRotation(signals: PauseSignals): boolean {
  return (
    signals.isUserPaused ||
    signals.isSelectorHovered ||
    signals.isStageHovered ||
    signals.isFocusPaused ||
    signals.isInteractionCooldown ||
    !signals.isInView ||
    signals.isDocumentHidden
  );
}

export function getWrappedCollectionIndex(
  currentIndex: number,
  delta: number,
  total: number,
): number {
  if (total <= 0) return 0;
  return (((currentIndex + delta) % total) + total) % total;
}

export function getTransitionDirection(fromIndex: number, toIndex: number, total: number): 1 | -1 {
  if (total <= 1 || fromIndex === toIndex) return 1;
  if (fromIndex === total - 1 && toIndex === 0) return 1;
  if (fromIndex === 0 && toIndex === total - 1) return -1;
  return toIndex > fromIndex ? 1 : -1;
}

interface UseAutoRotateCollectionOptions {
  itemCount: number;
  intervalMs?: number;
  resumeDelayMs?: number;
  reducedMotion?: boolean;
  containerRef: React.RefObject<HTMLElement | null>;
}

interface UseAutoRotateCollectionReturn {
  activeIndex: number;
  direction: 1 | -1;
  isPaused: boolean;
  isUserPaused: boolean;
  progressValue: MotionValue<number>;
  activateByHover: (index: number) => void;
  activateByTap: (index: number) => void;
  activateByKeyboard: (index: number) => void;
  setSelectorHovered: (hovered: boolean) => void;
  setStageHovered: (hovered: boolean) => void;
  setFocusPaused: (paused: boolean) => void;
  toggleUserPaused: () => void;
}

export function useAutoRotateCollection({
  itemCount,
  intervalMs = COLLECTION_AUTOPLAY_MS,
  resumeDelayMs = COLLECTION_INTERACTION_RESUME_MS,
  reducedMotion = false,
  containerRef,
}: UseAutoRotateCollectionOptions): UseAutoRotateCollectionReturn {
  const [activeIndex, setActiveIndex] = useState(0);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [isUserPaused, setIsUserPaused] = useState(false);
  const [isSelectorHovered, setIsSelectorHoveredState] = useState(false);
  const [isStageHovered, setIsStageHoveredState] = useState(false);
  const [isFocusPaused, setIsFocusPaused] = useState(false);
  const [isInteractionCooldown, setIsInteractionCooldown] = useState(false);
  const [isInView, setIsInView] = useState(true);
  const [isDocumentHidden, setIsDocumentHidden] = useState(false);

  const progressValue = useMotionValue(0);
  const elapsedMsRef = useRef(0);
  const lastFrameTimeRef = useRef<number | null>(null);
  const rafIdRef = useRef<number | null>(null);
  const resumeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reducedMotionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeIndexRef = useRef(0);
  const isSelectorHoveredRef = useRef(false);
  const isStageHoveredRef = useRef(false);

  const clearResumeTimer = useCallback(() => {
    if (resumeTimerRef.current !== null) {
      clearTimeout(resumeTimerRef.current);
      resumeTimerRef.current = null;
    }
  }, []);

  const clearReducedMotionTimer = useCallback(() => {
    if (reducedMotionTimerRef.current !== null) {
      clearTimeout(reducedMotionTimerRef.current);
      reducedMotionTimerRef.current = null;
    }
  }, []);

  const resetProgress = useCallback(() => {
    elapsedMsRef.current = 0;
    lastFrameTimeRef.current = null;
    progressValue.set(0);
  }, [progressValue]);

  const selectIndex = useCallback(
    (nextRawIndex: number) => {
      if (itemCount <= 0) return;
      const nextIndex = getWrappedCollectionIndex(nextRawIndex, 0, itemCount);
      const current = activeIndexRef.current;

      resetProgress();

      if (nextIndex !== current) {
        setDirection(getTransitionDirection(current, nextIndex, itemCount));
        activeIndexRef.current = nextIndex;
        setActiveIndex(nextIndex);
      }
    },
    [itemCount, resetProgress],
  );

  const scheduleInteractionResume = useCallback(() => {
    clearResumeTimer();
    setIsInteractionCooldown(true);
    resumeTimerRef.current = setTimeout(() => {
      setIsInteractionCooldown(false);
      resumeTimerRef.current = null;
    }, resumeDelayMs);
  }, [clearResumeTimer, resumeDelayMs]);

  const setSelectorHovered = useCallback(
    (hovered: boolean) => {
      isSelectorHoveredRef.current = hovered;
      setIsSelectorHoveredState(hovered);
      if (!hovered && !isStageHoveredRef.current) {
        // Clear any leftover click cooldown once pointer exits so autoplay resumes cleanly
        clearResumeTimer();
        setIsInteractionCooldown(false);
        lastFrameTimeRef.current = null;
      }
    },
    [clearResumeTimer],
  );

  const setStageHovered = useCallback(
    (hovered: boolean) => {
      isStageHoveredRef.current = hovered;
      setIsStageHoveredState(hovered);
      if (!hovered && !isSelectorHoveredRef.current) {
        clearResumeTimer();
        setIsInteractionCooldown(false);
        lastFrameTimeRef.current = null;
      }
    },
    [clearResumeTimer],
  );

  const setFocusPaused = useCallback((paused: boolean) => {
    setIsFocusPaused(paused);
    if (!paused) {
      lastFrameTimeRef.current = null;
    }
  }, []);

  const activateByHover = useCallback(
    (index: number) => {
      clearResumeTimer();
      setIsInteractionCooldown(false);
      isSelectorHoveredRef.current = true;
      setIsSelectorHoveredState(true);
      selectIndex(index);
    },
    [clearResumeTimer, selectIndex],
  );

  const activateByTap = useCallback(
    (index: number) => {
      selectIndex(index);
      // On touch/non-hover interactions, briefly pause after selection before resuming rotation
      if (!isSelectorHoveredRef.current && !isStageHoveredRef.current) {
        scheduleInteractionResume();
      }
    },
    [scheduleInteractionResume, selectIndex],
  );

  const activateByKeyboard = useCallback(
    (index: number) => {
      selectIndex(index);
      setIsFocusPaused(true);
    },
    [selectIndex],
  );

  const toggleUserPaused = useCallback(() => {
    setIsUserPaused((prev) => {
      const next = !prev;
      if (!next) {
        clearResumeTimer();
        setIsInteractionCooldown(false);
        lastFrameTimeRef.current = null;
      }
      return next;
    });
  }, [clearResumeTimer]);

  // Pause when tab is hidden
  useEffect(() => {
    if (typeof document === "undefined") return;

    const handleVisibilityChange = () => {
      const hidden = document.hidden;
      setIsDocumentHidden(hidden);
      if (!hidden) {
        lastFrameTimeRef.current = null;
      }
    };

    setIsDocumentHidden(document.hidden);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, []);

  // Pause when section is outside viewport
  useEffect(() => {
    const target = containerRef.current;
    if (!target || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        setIsInView(entry.isIntersecting);
        if (entry.isIntersecting) {
          lastFrameTimeRef.current = null;
        }
      },
      { threshold: 0.15 },
    );

    observer.observe(target);
    return () => {
      observer.disconnect();
    };
  }, [containerRef]);

  const isPaused = shouldPauseRotation({
    isUserPaused,
    isSelectorHovered,
    isStageHovered,
    isFocusPaused,
    isInteractionCooldown,
    isInView,
    isDocumentHidden,
  });

  // Main autoplay timer (GPU-friendly MotionValue rAF loop, or discrete timer for reduced motion)
  useEffect(() => {
    if (itemCount <= 1 || isPaused) {
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
      clearReducedMotionTimer();
      lastFrameTimeRef.current = null;
      return;
    }

    if (reducedMotion) {
      progressValue.set(1);

      const scheduleNext = () => {
        const remaining = Math.max(250, intervalMs - elapsedMsRef.current);
        reducedMotionTimerRef.current = setTimeout(() => {
          elapsedMsRef.current = 0;
          const nextIndex = getWrappedCollectionIndex(activeIndexRef.current, 1, itemCount);
          setDirection(1);
          activeIndexRef.current = nextIndex;
          setActiveIndex(nextIndex);
          scheduleNext();
        }, remaining);
      };

      scheduleNext();

      return () => {
        clearReducedMotionTimer();
      };
    }

    const tick = (now: number) => {
      if (lastFrameTimeRef.current === null) {
        lastFrameTimeRef.current = now;
      }

      const delta = Math.min(now - lastFrameTimeRef.current, 100);
      lastFrameTimeRef.current = now;
      elapsedMsRef.current += delta;

      const ratio = Math.min(elapsedMsRef.current / intervalMs, 1);
      progressValue.set(ratio);

      if (elapsedMsRef.current >= intervalMs) {
        elapsedMsRef.current = 0;
        progressValue.set(0);
        const nextIndex = getWrappedCollectionIndex(activeIndexRef.current, 1, itemCount);
        setDirection(1);
        activeIndexRef.current = nextIndex;
        setActiveIndex(nextIndex);
      }

      rafIdRef.current = requestAnimationFrame(tick);
    };

    rafIdRef.current = requestAnimationFrame(tick);

    return () => {
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
      lastFrameTimeRef.current = null;
    };
  }, [clearReducedMotionTimer, intervalMs, isPaused, itemCount, progressValue, reducedMotion]);

  // Cleanup all timers on unmount
  useEffect(() => {
    return () => {
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
      }
      clearResumeTimer();
      clearReducedMotionTimer();
    };
  }, [clearReducedMotionTimer, clearResumeTimer]);

  return {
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
  };
}
