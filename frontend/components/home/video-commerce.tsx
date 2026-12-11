"use client";

import { Play, Pause } from "lucide-react";
import { useState, useRef, useEffect } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ImageMaskReveal,
  LUXURY_EASE,
  MagneticWrapper,
  MaskedReveal,
  Tilt3DCard,
} from "@/components/motion/motion-primitives";

export function VideoCommerce() {
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const sectionRef = useRef<HTMLElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const prefersReducedMotion = Boolean(useReducedMotion());

  const togglePlay = async () => {
    if (videoRef.current) {
      if (isPlaying) {
        videoRef.current.pause();
        setIsPlaying(false);
      } else {
        setIsPlaying(true);
        try {
          await videoRef.current.play();
        } catch {
          setIsPlaying(false);
        }
      }
    }
  };

  // Pause automatically when scrolled outside viewport
  useEffect(() => {
    const section = sectionRef.current;
    const video = videoRef.current;
    if (!section || !video || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting && !video.paused) {
          video.pause();
          setIsPlaying(false);
        }
      },
      { threshold: 0.1 },
    );

    observer.observe(section);
    return () => observer.disconnect();
  }, []);

  const handleTimeUpdate = () => {
    const video = videoRef.current;
    if (!video || !video.duration) return;
    setProgress(video.currentTime / video.duration);
  };

  return (
    <section ref={sectionRef} className="gsap-section py-24 md:py-32 bg-background">
      <div className="container-luxe">
        <div className="flex flex-col md:flex-row gap-12 lg:gap-20 items-center justify-between">
          <div className="w-full md:w-1/2 flex flex-col justify-center order-2 md:order-1">
            <MaskedReveal>
              <p className="eyebrow mb-6">Drapeva in Motion</p>
              <h2 className="font-display text-4xl md:text-5xl lg:text-6xl mb-6">
                Grace in <br />
                <span className="font-serif italic font-light">Every Step</span>
              </h2>
            </MaskedReveal>
            <MaskedReveal delay={0.1}>
              <p className="text-muted-foreground leading-relaxed text-lg mb-10 max-w-xl">
                Every saree tells a story through its movement. Discover the graceful drape, rich
                textures, and intricate details through immersive videos designed to bring the
                collection closer to you. Experience the elegance before it arrives at your
                doorstep.
              </p>
            </MaskedReveal>

            <div className="flex items-center gap-6">
              <MagneticWrapper strength={0.25}>
                <button
                  type="button"
                  onClick={togglePlay}
                  aria-label={isPlaying ? "Pause video" : "Play video"}
                  className="relative flex items-center justify-center w-16 h-16 rounded-full border border-foreground/20 hover:border-foreground hover:bg-foreground hover:text-background transition-all duration-300 cursor-pointer"
                >
                  <AnimatePresence mode="wait" initial={false}>
                    {isPlaying ? (
                      <motion.span
                        key="pause"
                        initial={prefersReducedMotion ? false : { scale: 0.6, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        exit={prefersReducedMotion ? { opacity: 0 } : { scale: 0.6, opacity: 0 }}
                        transition={{ duration: 0.2, ease: LUXURY_EASE }}
                      >
                        <Pause className="w-5 h-5 fill-current" />
                      </motion.span>
                    ) : (
                      <motion.span
                        key="play"
                        initial={prefersReducedMotion ? false : { scale: 0.6, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        exit={prefersReducedMotion ? { opacity: 0 } : { scale: 0.6, opacity: 0 }}
                        transition={{ duration: 0.2, ease: LUXURY_EASE }}
                      >
                        <Play className="w-5 h-5 fill-current ml-0.5" />
                      </motion.span>
                    )}
                  </AnimatePresence>
                </button>
              </MagneticWrapper>
              <div className="text-sm font-medium tracking-widest uppercase">
                {isPlaying ? "Pause Video" : "Watch the drape"}
              </div>
            </div>
          </div>

          <div className="w-full md:w-1/2 flex justify-center order-1 md:order-2">
            <Tilt3DCard
              maxTilt={4}
              hoverElevation={-4}
              pressScale={0.99}
              className="aspect-[9/16] h-[60vh] md:h-[75vh]"
            >
              <ImageMaskReveal direction="center" className="h-full w-full">
                <div
                  className="relative w-full h-full overflow-hidden rounded-sm group cursor-pointer shadow-2xl bg-ink"
                  onClick={togglePlay}
                >
                  <video
                    ref={videoRef}
                    loop
                    muted
                    playsInline
                    onTimeUpdate={handleTimeUpdate}
                    className="absolute inset-0 w-full h-full object-cover transition-transform duration-1000 group-hover:scale-105"
                  >
                    <source src="/videos/saree_in_motion.mp4" type="video/mp4" />
                  </video>

                  <AnimatePresence>
                    {!isPlaying && (
                      <motion.div
                        key="video-overlay"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.3, ease: LUXURY_EASE }}
                        className="absolute inset-0 bg-black/25 flex items-center justify-center"
                      >
                        <div className="relative w-20 h-20 flex items-center justify-center">
                          {!prefersReducedMotion && (
                            <motion.span
                              aria-hidden="true"
                              animate={{ scale: [1, 1.32, 1], opacity: [0.45, 0, 0.45] }}
                              transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut" }}
                              className="absolute inset-0 rounded-full border border-background/70"
                            />
                          )}
                          <div className="w-20 h-20 bg-background/90 backdrop-blur-sm rounded-full flex items-center justify-center text-foreground group-hover:scale-110 transition-transform duration-300 shadow-xl">
                            <Play className="w-6 h-6 fill-current ml-1" />
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {/* Subtle bottom playback progress hairline */}
                  <div
                    aria-hidden="true"
                    className="absolute bottom-0 left-0 right-0 h-[2px] bg-white/20 z-20 pointer-events-none"
                  >
                    <div
                      className="h-full bg-white transition-transform duration-150 ease-linear origin-left"
                      style={{ transform: `scaleX(${progress})` }}
                    />
                  </div>
                </div>
              </ImageMaskReveal>
            </Tilt3DCard>
          </div>
        </div>
      </div>
    </section>
  );
}
