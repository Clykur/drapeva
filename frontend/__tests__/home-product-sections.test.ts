import { describe, it, expect } from "vitest";
import {
  getAlternateProductImage,
  getCardEntranceMotion,
} from "@/components/home/product-section-helpers";

describe("Homepage New Arrivals & Best Sellers animations and helpers", () => {
  it("resolves alternate product image from gallery or product images array", () => {
    expect(
      getAlternateProductImage({
        image: "/images/saree_wedding.png",
        gallery: ["/images/saree_wedding.png", "/images/saree_festive.png"],
        images: [],
      }),
    ).toBe("/images/saree_festive.png");

    expect(
      getAlternateProductImage({
        image: "/images/saree_wedding.png",
        gallery: ["/images/saree_wedding.png"],
        images: [
          {
            id: "1",
            product_id: "p1",
            url: "/images/saree_organza.png",
            alt_text: null,
            is_featured: false,
            sort_order: 1,
            created_at: "",
          },
        ],
      }),
    ).toBe("/images/saree_organza.png");

    expect(
      getAlternateProductImage({
        image: "/images/saree_wedding.png",
        gallery: ["/images/saree_wedding.png"],
        images: [],
      }),
    ).toBeNull();
  });

  it("provides distinct staggered entrance motion for new arrivals and bestsellers", () => {
    const newArrival = getCardEntranceMotion("new-arrivals", 2, true, false);
    const bestseller = getCardEntranceMotion("bestsellers", 2, true, false);

    expect(newArrival.initial).toEqual({ opacity: 0, y: 24 });
    expect(newArrival.animate).toEqual({ opacity: 1, y: 0 });
    expect((newArrival.transition as { delay?: number }).delay).toBeCloseTo(0.16);

    expect(bestseller.initial).toEqual({ opacity: 0, x: 24, scale: 0.97 });
    expect(bestseller.animate).toEqual({ opacity: 1, x: 0, scale: 1 });
    expect((bestseller.transition as { delay?: number }).delay).toBeCloseTo(0.18);
  });

  it("caps stagger delay for horizontally scrolled cards and respects reduced motion", () => {
    const farCard = getCardEntranceMotion("new-arrivals", 7, true, false);
    expect((farCard.transition as { delay?: number }).delay).toBeCloseTo(0.32);

    const reduced = getCardEntranceMotion("bestsellers", 2, true, true);
    expect(reduced.initial).toBe(false);
    expect(reduced.transition).toEqual({ duration: 0 });
  });
});
