import type { Product } from "@/lib/types";

export type ProductCardEditorialVariant = "default" | "new-arrivals" | "bestsellers";

export function getAlternateProductImage(
  product: Pick<Product, "image" | "gallery" | "images">,
): string | null {
  const fromGallery = product.gallery?.find((url) => Boolean(url) && url !== product.image);
  if (fromGallery) return fromGallery;

  const fromImages = product.images?.find(
    (img) => Boolean(img.url) && img.url !== product.image,
  )?.url;
  return fromImages ?? null;
}

export function getCardEntranceMotion(
  variant: ProductCardEditorialVariant,
  index: number,
  isInView: boolean,
  reducedMotion: boolean,
) {
  if (reducedMotion || variant === "default") {
    return {
      initial: false as const,
      animate: { opacity: 1, x: 0, y: 0, scale: 1 },
      transition: { duration: 0 },
    };
  }

  const staggerDelay = Math.min(index, 4) * (variant === "bestsellers" ? 0.09 : 0.08);

  if (variant === "bestsellers") {
    return {
      initial: { opacity: 0, x: 24, scale: 0.97 },
      animate: isInView ? { opacity: 1, x: 0, scale: 1 } : { opacity: 0, x: 24, scale: 0.97 },
      transition: {
        duration: 0.7,
        delay: staggerDelay,
        ease: [0.16, 1, 0.3, 1] as const,
      },
    };
  }

  return {
    initial: { opacity: 0, y: 24 },
    animate: isInView ? { opacity: 1, y: 0 } : { opacity: 0, y: 24 },
    transition: {
      duration: 0.65,
      delay: staggerDelay,
      ease: [0.22, 1, 0.36, 1] as const,
    },
  };
}
