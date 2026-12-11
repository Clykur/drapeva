"use client";

import { useRef, useEffect } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { motion, useMotionValue, useReducedMotion, useSpring } from "framer-motion";
import { ArrowRight } from "lucide-react";
import { HERO_VIDEO } from "@/lib/media";
import { MagneticWrapper, useIsFinePointer } from "@/components/motion/motion-primitives";

export function HeroSection() {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const prefersReducedMotion = Boolean(useReducedMotion());
  const isFinePointer = useIsFinePointer();

  // Subtle pointer-driven layered depth on desktop (zero React re-renders)
  const bgX = useMotionValue(0);
  const bgY = useMotionValue(0);
  const fgX = useMotionValue(0);
  const fgY = useMotionValue(0);

  const smoothBgX = useSpring(bgX, { stiffness: 90, damping: 24 });
  const smoothBgY = useSpring(bgY, { stiffness: 90, damping: 24 });
  const smoothFgX = useSpring(fgX, { stiffness: 120, damping: 26 });
  const smoothFgY = useSpring(fgY, { stiffness: 120, damping: 26 });

  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);

    const mm = gsap.matchMedia();

    mm.add("(prefers-reduced-motion: no-preference)", () => {
      const ctx = gsap.context(() => {
        // Subtle cinematic scale settle on background media
        gsap.fromTo(
          ".hero-video-scale",
          { scale: 1.1 },
          { scale: 1.0, duration: 2.0, ease: "power3.out" },
        );

        // Scroll-linked parallax between background media and foreground typography
        gsap.to(".hero-media", {
          yPercent: 26,
          ease: "none",
          scrollTrigger: {
            trigger: containerRef.current,
            start: "top top",
            end: "bottom top",
            scrub: true,
          },
        });

        gsap.to(".hero-foreground", {
          yPercent: -10,
          opacity: 0.25,
          ease: "none",
          scrollTrigger: {
            trigger: containerRef.current,
            start: "top top",
            end: "bottom top",
            scrub: true,
          },
        });

        // Masked cinematic line-by-line reveal
        gsap.fromTo(
          ".hero-text-line",
          { yPercent: 110, opacity: 0 },
          {
            yPercent: 0,
            opacity: 1,
            duration: 1.25,
            stagger: 0.14,
            ease: "power4.out",
            delay: 0.12,
          },
        );
      }, containerRef);

      return () => ctx.revert();
    });

    return () => mm.revert();
  }, []);

  // Pause hero video when scrolled completely outside viewport to conserve GPU/battery
  useEffect(() => {
    const el = containerRef.current;
    const video = videoRef.current;
    if (!el || !video || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          video.play().catch(() => {});
        } else {
          video.pause();
        }
      },
      { threshold: 0.05 },
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (prefersReducedMotion || !isFinePointer || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;

    bgX.set(-nx * 18);
    bgY.set(-ny * 12);
    fgX.set(nx * 10);
    fgY.set(ny * 6);
  };

  const handlePointerLeave = () => {
    bgX.set(0);
    bgY.set(0);
    fgX.set(0);
    fgY.set(0);
  };

  const parallaxActive = !prefersReducedMotion && isFinePointer;

  return (
    <section
      id="home"
      ref={containerRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className="relative h-[calc(100svh-56px)] sm:h-[calc(100svh-64px)] md:h-[calc(100svh-72px)] w-full overflow-hidden bg-foreground text-background"
      data-hero-section
    >
      <motion.div
        className="hero-media absolute inset-0 h-[120%] w-full -top-[10%] will-change-transform"
        style={parallaxActive ? { x: smoothBgX, y: smoothBgY } : undefined}
      >
        <div className="hero-video-scale h-full w-full will-change-transform">
          <video
            ref={videoRef}
            autoPlay
            loop
            muted
            playsInline
            className="h-full w-full object-cover opacity-80"
          >
            <source src={HERO_VIDEO} type="video/mp4" />
          </video>
        </div>
        <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-black/25 to-black/10" />
      </motion.div>

      <motion.div
        className="hero-foreground container-luxe relative z-10 flex h-full flex-col justify-end pb-24 md:pb-32 will-change-transform"
        style={parallaxActive ? { x: smoothFgX, y: smoothFgY } : undefined}
      >
        <div className="max-w-4xl">
          <div className="overflow-hidden mb-4 sm:mb-6">
            <p className="hero-text-line eyebrow flex items-center gap-3 text-background/80">
              <span aria-hidden="true" className="inline-block h-px w-8 bg-background/60" />
              Since 2026
            </p>
          </div>

          <h1 className="font-display text-[2rem] leading-[1.08] sm:text-5xl md:text-7xl lg:text-8xl xl:text-[100px] tracking-tight break-words">
            <span className="block overflow-hidden">
              <span className="hero-text-line block">Comfort in Every</span>
            </span>
            <span className="block overflow-hidden">
              <span className="hero-text-line block font-serif italic font-light">Drape.</span>
            </span>
          </h1>

          <div className="overflow-hidden mt-4">
            <p className="hero-text-line max-w-md text-sm leading-relaxed text-background/80 font-light">
              Explore our collection of comfortable and elegant sarees, designed to make you look
              beautiful and feel confident every day.
            </p>
          </div>

          <div className="overflow-hidden mt-8">
            <div className="hero-text-line flex flex-col sm:flex-row gap-6 items-start sm:items-center">
              <MagneticWrapper strength={0.2}>
                <a
                  href="#collections"
                  className="group relative overflow-hidden inline-flex items-center gap-4 bg-background text-foreground px-8 py-4 text-xs tracking-[0.2em] uppercase transition-colors duration-300 hover:bg-background/95"
                >
                  <span className="relative z-10 font-semibold">Explore Collections</span>
                  <ArrowRight
                    className="relative z-10 h-3.5 w-3.5 transition-transform duration-300 group-hover:translate-x-1.5"
                    aria-hidden="true"
                  />
                </a>
              </MagneticWrapper>
            </div>
          </div>
        </div>
      </motion.div>

      {/* Bottom Marquee */}
      <div className="absolute bottom-0 left-0 right-0 z-20 bg-ink text-background overflow-hidden h-10 flex items-center border-t border-border/20">
        <div className="flex animate-marquee whitespace-nowrap text-[0.55rem] sm:text-[0.7rem] tracking-[0.32em] uppercase font-limelight hover:[animation-play-state:paused]">
          {Array.from({ length: 12 }).map((_, i) => (
            <div key={i} className="flex shrink-0 gap-12 px-6 items-center">
              <span className="pt-1">DRAPEVA</span>
              <img
                src="/media/correct.png"
                alt="*"
                width={14}
                height={14}
                className="h-3.5 w-3.5 invert brightness-0"
              />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
