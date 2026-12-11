"use client";

import { useState } from "react";
import { Plus, Minus } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { LUXURY_EASE, MaskedReveal } from "@/components/motion/motion-primitives";

const faqs = [
  {
    question: "How long does delivery take?",
    answer:
      "Every order undergoes careful quality inspection and secure packaging before dispatch. Delivery timelines may vary depending on your shipping location. Orders within 1,000 km qualify for free delivery, while a delivery charge applies to destinations beyond 1,000 km. Tracking details will be shared via SMS and email once your order has been dispatched.",
  },
  {
    question: "How can I track my order?",
    answer:
      "Once your order is dispatched, you'll receive a tracking link via email. You can use this link to monitor your shipment in real time.",
  },
  {
    question: "What if I receive a damaged or incorrect product?",
    answer:
      "Customer satisfaction is our priority. If you receive a damaged, defective, or incorrect item, please contact us within 48 hours of delivery, and our team will assist you with a replacement or resolution.",
  },
  {
    question: "Do the saree colors match the photos?",
    answer:
      "We strive to display product colors as accurately as possible. However, slight variations may occur due to different screen settings, lighting conditions, and photography.",
  },
  {
    question: "What payment methods do you accept?",
    answer:
      "We accept UPI, credit cards, debit cards, net banking, and other secure payment methods to ensure a smooth shopping experience.",
  },
];

export function FaqAccordion() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);
  const prefersReducedMotion = Boolean(useReducedMotion());

  return (
    <section className="gsap-section py-24 md:py-32 bg-muted/5">
      <div className="container-luxe max-w-4xl">
        <div className="text-center mb-16">
          <MaskedReveal>
            <p className="eyebrow mb-4">Support</p>
            <h2 className="font-display text-3xl md:text-5xl">Frequently Asked Questions</h2>
          </MaskedReveal>
        </div>

        <div className="space-y-4">
          {faqs.map((faq, index) => {
            const isOpen = openIndex === index;
            return (
              <div
                key={index}
                className={`border-b border-border overflow-hidden transition-colors duration-300 ${isOpen ? "bg-background" : ""}`}
              >
                <button
                  type="button"
                  onClick={() => setOpenIndex(isOpen ? null : index)}
                  aria-expanded={isOpen}
                  className="w-full flex items-center justify-between py-6 px-4 md:px-8 text-left hover:text-foreground/70 transition-colors cursor-pointer"
                >
                  <span className="font-display text-xl md:text-2xl">{faq.question}</span>
                  <motion.div
                    animate={prefersReducedMotion ? undefined : { rotate: isOpen ? 180 : 0 }}
                    transition={{ duration: 0.35, ease: LUXURY_EASE }}
                    className="shrink-0 ml-4"
                  >
                    {isOpen ? <Minus className="w-5 h-5" /> : <Plus className="w-5 h-5" />}
                  </motion.div>
                </button>
                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div
                      key="faq-answer"
                      initial={prefersReducedMotion ? false : { height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={prefersReducedMotion ? { opacity: 0 } : { height: 0, opacity: 0 }}
                      transition={{ duration: prefersReducedMotion ? 0 : 0.38, ease: LUXURY_EASE }}
                      className="overflow-hidden"
                    >
                      <p className="pb-8 px-4 md:px-8 text-muted-foreground leading-relaxed">
                        {faq.answer}
                      </p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
