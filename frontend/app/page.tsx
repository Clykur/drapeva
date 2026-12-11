"use client";

import { useQuery } from "@tanstack/react-query";
import { useProductsStore } from "@/lib/products-store";
import { useRef, useEffect, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";

import { HeroSection } from "@/components/home/hero-section";
import { NewArrivalsSection, BestsellersSection } from "@/components/home/home-product-sections";
import { WhyChooseUs } from "@/components/home/why-choose-us";
import { ShopByOccasion } from "@/components/home/shop-by-occasion";
import { FabricDiscovery } from "@/components/home/fabric-discovery";
import { VideoCommerce } from "@/components/home/video-commerce";
import { HeritageStory } from "@/components/home/heritage-story";
import { StyleGallery } from "@/components/home/style-gallery";
import { PremiumPackaging } from "@/components/home/premium-packaging";

import { FounderStory } from "@/components/home/founder-story";
import { FaqAccordion } from "@/components/home/faq-accordion";

if (typeof window !== "undefined") {
  gsap.registerPlugin(ScrollTrigger);
}

function ProductSkeleton() {
  return (
    <div className="animate-pulse">
      <div className="aspect-[3/4] bg-muted/10" />
      <div className="mt-3 h-3 w-3/4 bg-muted/10 rounded" />
      <div className="mt-2 h-3 w-1/2 bg-muted/10 rounded" />
    </div>
  );
}

// ====
// PUBLIC HOME PAGE (For Guests)
// ============================================================
function PublicHome() {
  const containerRef = useRef<HTMLDivElement>(null);
  const newArrivals = useProductsStore((state) => state.newArrivals).slice(0, 8);
  const bestsellers = useProductsStore((state) => state.bestsellers).slice(0, 8);
  const [loading, setLoading] = useState(newArrivals.length === 0 || bestsellers.length === 0);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadData = async (force = false) => {
    setLoadError(null);
    setLoading(true);
    try {
      await Promise.all([
        useProductsStore.getState().fetchNewArrivals(8, force),
        useProductsStore.getState().fetchBestsellers(8, force),
      ]);
    } catch (err) {
      console.error(err);
      setLoadError("Unable to load curated collections right now. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData(false);
  }, []);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();

      mm.add("(prefers-reduced-motion: no-preference)", () => {
        const sections = gsap.utils.toArray<HTMLElement>(".gsap-section");
        sections.forEach((section) => {
          gsap.fromTo(
            section,
            { y: 36, opacity: 0 },
            {
              y: 0,
              opacity: 1,
              duration: 0.9,
              ease: "power3.out",
              clearProps: "transform",
              scrollTrigger: {
                trigger: section,
                start: "top 86%",
                once: true,
              },
            },
          );
        });
      });

      return () => mm.revert();
    },
    { scope: containerRef },
  );

  return (
    <div ref={containerRef}>
      <HeroSection />

      {/* NEW ARRIVALS */}
      <NewArrivalsSection
        products={newArrivals}
        loading={loading}
        loadError={loadError}
        onRetry={() => loadData(true)}
      />

      <ShopByOccasion />
      <WhyChooseUs />
      <FabricDiscovery />

      {/* BESTSELLERS */}
      <BestsellersSection products={bestsellers} loading={loading} />

      <VideoCommerce />
      <HeritageStory />
      <PremiumPackaging />
      <StyleGallery />
      <FounderStory />
      <FaqAccordion />
    </div>
  );
}

// ====
// MAIN CONTAINER COMPONENT
// ============================================================
export default function Home() {
  return <PublicHome />;
}
