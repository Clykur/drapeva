"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  AnimatePresence,
  motion,
  useInView,
  useMotionTemplate,
  useMotionValue,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
  type HTMLMotionProps,
} from "framer-motion";
import { Heart } from "lucide-react";

export const LUXURY_EASE = [0.16, 1, 0.3, 1] as const;
export const LUXURY_EASE_SOFT = [0.22, 1, 0.36, 1] as const;

/**
 * Detects whether the active device has a fine hover-capable pointer (desktop mouse/trackpad).
 * Prevents unnecessary pointer-tracking listeners on touch devices.
 */
export function useIsFinePointer(): boolean {
  const [isFine, setIsFine] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(hover: hover) and (pointer: fine)");
    const update = () => setIsFine(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  return isFine;
}

interface Tilt3DCardProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  maxTilt?: number;
  hoverElevation?: number;
  pressScale?: number;
  glare?: boolean;
  perspective?: number;
  disabled?: boolean;
}

/**
 * GPU-accelerated perspective 3D tilt container using Framer Motion MotionValues
 * so cursor movement produces zero React re-renders.
 */
export function Tilt3DCard({
  children,
  className = "",
  maxTilt = 6,
  hoverElevation = -4,
  pressScale = 0.985,
  glare = true,
  perspective = 1000,
  disabled = false,
  ...rest
}: Tilt3DCardProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const prefersReducedMotion = Boolean(useReducedMotion());
  const isFinePointer = useIsFinePointer();
  const isEnabled = !disabled && !prefersReducedMotion && isFinePointer;

  const rotateX = useMotionValue(0);
  const rotateY = useMotionValue(0);
  const mouseX = useMotionValue(50);
  const mouseY = useMotionValue(50);
  const glareOpacity = useMotionValue(0);

  const springConfig = { stiffness: 260, damping: 24, mass: 0.6 };
  const smoothRotateX = useSpring(rotateX, springConfig);
  const smoothRotateY = useSpring(rotateY, springConfig);
  const smoothGlareOpacity = useSpring(glareOpacity, { stiffness: 200, damping: 28 });

  const glareBackground = useMotionTemplate`radial-gradient(360px circle at ${mouseX}% ${mouseY}%, rgba(255,255,255,0.14), transparent 70%)`;

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isEnabled || !cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;

    rotateY.set((px - 0.5) * maxTilt * 2);
    rotateX.set((0.5 - py) * maxTilt * 2);
    mouseX.set(px * 100);
    mouseY.set(py * 100);
    glareOpacity.set(1);
  };

  const handlePointerLeave = () => {
    rotateX.set(0);
    rotateY.set(0);
    glareOpacity.set(0);
  };

  if (prefersReducedMotion || disabled) {
    return (
      <div className={className} {...rest}>
        {children}
      </div>
    );
  }

  return (
    <div style={{ perspective: `${perspective}px` }} className={className} {...rest}>
      <motion.div
        ref={cardRef}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        style={
          isEnabled
            ? {
                rotateX: smoothRotateX,
                rotateY: smoothRotateY,
                transformStyle: "preserve-3d",
              }
            : undefined
        }
        whileHover={isEnabled ? { y: hoverElevation } : undefined}
        whileTap={{ scale: pressScale }}
        transition={{ duration: 0.25, ease: LUXURY_EASE }}
        className="relative h-full w-full will-change-transform transition-shadow duration-500 ease-out [@media(hover:hover)]:hover:shadow-[0_18px_40px_-16px_rgba(0,0,0,0.14)]"
      >
        {children}
        {glare && isEnabled && (
          <motion.div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-20"
            style={{
              opacity: smoothGlareOpacity,
              background: glareBackground,
            }}
          />
        )}
      </motion.div>
    </div>
  );
}

interface MagneticWrapperProps {
  children: React.ReactNode;
  className?: string;
  strength?: number;
  disabled?: boolean;
}

/**
 * Subtle magnetic cursor pull for buttons and focal links on desktop fine pointers.
 */
export function MagneticWrapper({
  children,
  className = "",
  strength = 0.22,
  disabled = false,
}: MagneticWrapperProps) {
  const ref = useRef<HTMLDivElement>(null);
  const prefersReducedMotion = Boolean(useReducedMotion());
  const isFinePointer = useIsFinePointer();
  const isEnabled = !disabled && !prefersReducedMotion && isFinePointer;

  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const springX = useSpring(x, { stiffness: 300, damping: 22, mass: 0.4 });
  const springY = useSpring(y, { stiffness: 300, damping: 22, mass: 0.4 });

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isEnabled || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const offsetX = e.clientX - (rect.left + rect.width / 2);
    const offsetY = e.clientY - (rect.top + rect.height / 2);
    x.set(Math.max(-10, Math.min(10, offsetX * strength)));
    y.set(Math.max(-8, Math.min(8, offsetY * strength)));
  };

  const handlePointerLeave = () => {
    x.set(0);
    y.set(0);
  };

  return (
    <motion.div
      ref={ref}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      style={isEnabled ? { x: springX, y: springY } : undefined}
      whileTap={prefersReducedMotion ? undefined : { scale: 0.97 }}
      className={`inline-flex ${className}`}
    >
      {children}
    </motion.div>
  );
}

interface MaskedRevealProps {
  children: React.ReactNode;
  className?: string;
  delay?: number;
  duration?: number;
  yOffset?: number;
  once?: boolean;
}

/**
 * Editorial masked upward reveal for headlines, eyebrows, and captions.
 */
export function MaskedReveal({
  children,
  className = "",
  delay = 0,
  duration = 0.8,
  yOffset = 28,
  once = true,
}: MaskedRevealProps) {
  const ref = useRef<HTMLDivElement>(null);
  const isInView = useInView(ref, { once, amount: 0.15 });
  const prefersReducedMotion = Boolean(useReducedMotion());

  if (prefersReducedMotion) {
    return <div className={className}>{children}</div>;
  }

  return (
    <div ref={ref} className={`overflow-hidden ${className}`}>
      <motion.div
        initial={{ y: yOffset, opacity: 0 }}
        animate={isInView ? { y: 0, opacity: 1 } : { y: yOffset, opacity: 0 }}
        transition={{ duration, delay, ease: LUXURY_EASE }}
      >
        {children}
      </motion.div>
    </div>
  );
}

interface ImageMaskRevealProps {
  children: React.ReactNode;
  className?: string;
  delay?: number;
  duration?: number;
  direction?: "up" | "left" | "center";
}

/**
 * Clip-path and subtle scale-settle reveal for luxury editorial photography.
 */
export function ImageMaskReveal({
  children,
  className = "",
  delay = 0,
  duration = 0.95,
  direction = "up",
}: ImageMaskRevealProps) {
  const ref = useRef<HTMLDivElement>(null);
  const isInView = useInView(ref, { once: true, amount: 0.05 });
  const prefersReducedMotion = Boolean(useReducedMotion());

  if (prefersReducedMotion) {
    return <div className={className}>{children}</div>;
  }

  const initialClip =
    direction === "left"
      ? "inset(0% 14% 0% 0%)"
      : direction === "center"
        ? "inset(6% 6% 6% 6%)"
        : "inset(12% 0% 0% 0%)";

  return (
    <motion.div
      ref={ref}
      initial={{ clipPath: initialClip, opacity: 0.3, scale: 1.04 }}
      animate={
        isInView
          ? { clipPath: "inset(0% 0% 0% 0%)", opacity: 1, scale: 1 }
          : { clipPath: initialClip, opacity: 0.3, scale: 1.04 }
      }
      transition={{ duration, delay, ease: LUXURY_EASE }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

interface ScrollParallaxProps extends HTMLMotionProps<"div"> {
  children: React.ReactNode;
  offset?: number;
}

/**
 * Scroll-linked vertical parallax layer that stays paused when outside the viewport
 * and disables automatically for reduced-motion preferences.
 */
export function ScrollParallax({
  children,
  offset = 32,
  className = "",
  style,
  ...rest
}: ScrollParallaxProps) {
  const ref = useRef<HTMLDivElement>(null);
  const prefersReducedMotion = Boolean(useReducedMotion());
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start end", "end start"],
  });
  const y = useTransform(scrollYProgress, [0, 1], [-offset, offset]);

  if (prefersReducedMotion) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div ref={ref} style={{ y, ...style }} className={className} {...rest}>
      {children}
    </motion.div>
  );
}

interface AnimatedHeartIconProps {
  filled: boolean;
  className?: string;
}

/**
 * Wishlist heart micro-interaction with spring bounce and delicate burst ring.
 */
export function AnimatedHeartIcon({ filled, className = "h-5 w-5" }: AnimatedHeartIconProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());

  return (
    <span className="relative inline-flex items-center justify-center">
      <AnimatePresence>
        {filled && !prefersReducedMotion && (
          <motion.span
            key="heart-burst"
            aria-hidden="true"
            initial={{ scale: 0.5, opacity: 0.75 }}
            animate={{ scale: 1.85, opacity: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.45, ease: LUXURY_EASE }}
            className="pointer-events-none absolute inset-0 rounded-full border border-foreground/60"
          />
        )}
      </AnimatePresence>
      <motion.span
        key={filled ? "wished" : "unwished"}
        initial={prefersReducedMotion ? false : { scale: filled ? 0.72 : 0.9 }}
        animate={{ scale: 1 }}
        transition={
          prefersReducedMotion
            ? { duration: 0 }
            : { type: "spring", stiffness: 460, damping: 18, mass: 0.6 }
        }
        className="inline-flex"
      >
        <Heart className={className} />
      </motion.span>
    </span>
  );
}
