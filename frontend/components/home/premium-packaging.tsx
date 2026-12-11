"use client";

import { useRef } from "react";
import { Gift } from "lucide-react";
import { motion, useInView, useReducedMotion } from "framer-motion";
import {
  ImageMaskReveal,
  LUXURY_EASE,
  MaskedReveal,
  ScrollParallax,
} from "@/components/motion/motion-primitives";

const checklist = [
  "Quality Checked Before Dispatch",
  "Safe & Secure Packaging",
  "Reliable Nationwide Delivery",
  "Order Tracking via Email",
];

export function PremiumPackaging() {
  const listRef = useRef<HTMLUListElement>(null);
  const isInView = useInView(listRef, { once: true, amount: 0.2 });
  const prefersReducedMotion = Boolean(useReducedMotion());

  return (
    <section className="gsap-section py-24 md:py-32 bg-background border-t border-border">
      <div className="container-luxe">
        <div className="grid md:grid-cols-2 gap-12 lg:gap-24 items-center">
          <div className="flex flex-col justify-center">
            <motion.div
              initial={prefersReducedMotion ? false : { scale: 0.85, opacity: 0 }}
              whileInView={{ scale: 1, opacity: 1 }}
              viewport={{ once: true, amount: 0.4 }}
              transition={{ duration: 0.5, ease: LUXURY_EASE }}
              className="mb-6 inline-flex h-12 w-12 items-center justify-center rounded-full bg-muted/30 text-foreground"
            >
              <Gift className="h-5 w-5" strokeWidth={1.5} />
            </motion.div>
            <MaskedReveal>
              <p className="eyebrow mb-4">The Unboxing Experience</p>
              <h2 className="font-display text-4xl md:text-5xl lg:text-6xl mb-6">
                Packaged With <br />
                <span className="font-serif italic font-light">Love & Care</span>
              </h2>
            </MaskedReveal>
            <MaskedReveal delay={0.1}>
              <p className="text-muted-foreground leading-relaxed mb-8">
                Every Drapeva saree is carefully inspected, neatly packed, and securely prepared for
                delivery. We take every precaution to ensure your order reaches you in excellent
                condition, ready to be worn and cherished.
              </p>
            </MaskedReveal>

            <ul ref={listRef} className="space-y-4 mb-10">
              {checklist.map((item, idx) => (
                <motion.li
                  key={item}
                  initial={prefersReducedMotion ? false : { opacity: 0, x: -14 }}
                  animate={
                    isInView || prefersReducedMotion ? { opacity: 1, x: 0 } : { opacity: 0, x: -14 }
                  }
                  transition={{
                    duration: prefersReducedMotion ? 0 : 0.5,
                    delay: prefersReducedMotion ? 0 : idx * 0.08,
                    ease: LUXURY_EASE,
                  }}
                  className="flex items-center gap-3 text-sm font-medium"
                >
                  <div className="h-1.5 w-1.5 rounded-full bg-foreground" />
                  {item}
                </motion.li>
              ))}
            </ul>
          </div>

          <ScrollParallax offset={-16}>
            <ImageMaskReveal
              direction="up"
              className="relative aspect-square md:aspect-[4/5] bg-muted/10 overflow-hidden"
            >
              <img
                src="/images/saree_organza.png"
                alt="Premium packaging"
                width={600}
                height={750}
                loading="lazy"
                decoding="async"
                className="absolute inset-0 w-full h-full object-cover transition-transform duration-1000 ease-out hover:scale-105"
              />
            </ImageMaskReveal>
          </ScrollParallax>
        </div>
      </div>
    </section>
  );
}
