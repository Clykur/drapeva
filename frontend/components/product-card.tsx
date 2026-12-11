"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Plus, Minus, Star } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { toast } from "sonner";
import { useShop } from "@/lib/store";
import { formatINR } from "@/lib/types";
import type { Product } from "@/lib/types";
import { useAuth } from "@/lib/auth-store";
import {
  getAlternateProductImage,
  type ProductCardEditorialVariant,
} from "@/components/home/product-section-helpers";
import { AnimatedHeartIcon, LUXURY_EASE, Tilt3DCard } from "@/components/motion/motion-primitives";

export type { ProductCardEditorialVariant };

interface ProductCardProps {
  product: Product;
  wishlistMode?: boolean;
  editorialVariant?: ProductCardEditorialVariant;
  rankIndex?: number;
}

export function ProductCard({
  product,
  wishlistMode = false,
  editorialVariant = "default",
  rankIndex: _rankIndex,
}: ProductCardProps) {
  const { wishlist, toggleWishlist, cart, addToCart, updateQty, removeFromCart } = useShop();
  const isAuthenticated = useAuth((s) => s.isAuthenticated());
  const router = useRouter();
  const prefersReducedMotion = Boolean(useReducedMotion());
  const isWished = wishlist.includes(product.id);
  const displayPrice = product.sale_price || product.price;
  const originalPrice = product.sale_price ? product.price : null;
  const cartItem = cart.find((c) => c.product.id === product.id);
  const qty = cartItem ? cartItem.qty : 0;

  const isEditorial = editorialVariant !== "default";
  const isBestsellerHighlight = editorialVariant === "bestsellers";
  const alternateImage = getAlternateProductImage(product);

  // Calculate average rating from approved reviews
  const approvedReviews = product.reviews?.filter((r) => r.is_approved !== false) || [];
  const avgRating =
    approvedReviews.length > 0
      ? approvedReviews.reduce((sum, r) => sum + r.rating, 0) / approvedReviews.length
      : 0;

  return (
    <Tilt3DCard
      maxTilt={5}
      hoverElevation={-5}
      pressScale={0.985}
      glare
      className="group relative h-full"
    >
      <article className="relative h-full">
        {/* Image Container */}
        <div
          className={`relative aspect-[3/4] overflow-hidden bg-champagne/30 transition-shadow duration-500 [@media(hover:hover)]:group-hover:shadow-[0_14px_32px_-12px_rgba(0,0,0,0.18)] ${
            isBestsellerHighlight
              ? "border border-border/70 transition-colors duration-500 [@media(hover:hover)]:group-hover:border-foreground/35 motion-reduce:transition-none"
              : ""
          }`}
        >
          <Link href={`/product/${product.slug}`} className="block h-full w-full">
            <img
              src={product.image || "/media/placeholder-saree.jpg"}
              alt={product.name}
              loading="lazy"
              decoding="async"
              width={600}
              height={800}
              className={`h-full w-full object-cover transition-all duration-700 ease-out motion-reduce:transition-none motion-reduce:transform-none ${
                alternateImage
                  ? "[@media(hover:hover)]:group-hover:scale-[1.06] [@media(hover:hover)]:group-hover:opacity-0"
                  : "[@media(hover:hover)]:group-hover:scale-[1.06]"
              }`}
              onError={(e) => {
                (e.target as HTMLImageElement).src = "/media/placeholder-saree.jpg";
              }}
            />

            {alternateImage && (
              <img
                src={alternateImage}
                alt={`${product.name} alternate view`}
                loading="lazy"
                decoding="async"
                width={600}
                height={800}
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-0 scale-100 transition-all duration-700 ease-out [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:group-hover:scale-[1.06] motion-reduce:hidden"
                onError={(e) => {
                  (e.target as HTMLImageElement).style.display = "none";
                }}
              />
            )}

            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/25 via-transparent to-transparent opacity-0 transition-opacity duration-500 [@media(hover:hover)]:group-hover:opacity-100 motion-reduce:hidden"
            />
          </Link>

          {/* Badge — new arrival or bestseller */}
          {(product.is_new_arrival || product.is_bestseller || isBestsellerHighlight) && (
            <div className="absolute top-3 left-3 z-10 flex items-center gap-1.5">
              {isBestsellerHighlight ? (
                <span className="bg-foreground text-background px-2.5 py-1 text-[9px] uppercase tracking-[0.2em] font-semibold transition-transform duration-300 [@media(hover:hover)]:group-hover:-translate-y-0.5 motion-reduce:transition-none">
                  {product.is_bestseller ? "Best Seller" : "Signature"}
                </span>
              ) : (
                <span
                  className={`bg-gold text-gold-foreground px-2 py-0.5 text-[9px] uppercase tracking-[0.2em] font-semibold ${
                    isEditorial
                      ? "transition-transform duration-300 [@media(hover:hover)]:group-hover:-translate-y-0.5 motion-reduce:transition-none"
                      : ""
                  }`}
                >
                  {product.is_new_arrival ? "New" : "Best Seller"}
                </span>
              )}
            </div>
          )}

          {/* Sale badge */}
          {product.sale_price && (
            <div className="absolute top-3 right-12 z-10">
              <span className="bg-destructive text-white px-2 py-0.5 text-[9px] uppercase tracking-[0.2em] font-semibold">
                Sale
              </span>
            </div>
          )}

          {/* Out of stock overlay */}
          {!product.inStock && (
            <div className="absolute inset-0 z-10 bg-background/60 flex items-center justify-center">
              <span className="border border-border bg-background px-4 py-2 text-xs uppercase tracking-[0.2em]">
                Sold Out
              </span>
            </div>
          )}

          {/* Wishlist */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (!isAuthenticated) {
                router.push(
                  `/login?redirect=${encodeURIComponent(window.location.pathname + window.location.search)}&message=${encodeURIComponent("Please sign in to continue shopping.")}`,
                );
                return;
              }
              toggleWishlist(product);
            }}
            className="absolute top-2.5 right-2.5 z-10 p-2 transition-transform duration-300 hover:scale-110 active:scale-90 motion-reduce:transition-none cursor-pointer"
            aria-label={isWished ? "Remove from wishlist" : "Add to wishlist"}
          >
            <AnimatedHeartIcon
              filled={isWished}
              className={`h-5 w-5 transition-colors duration-300 ${
                isWished ? "fill-gold text-gold" : "text-white drop-shadow-sm"
              }`}
            />
          </button>

          {/* Quick Add to Bag / Quantity drawer */}
          <div
            className={`absolute bottom-0 inset-x-0 z-10 bg-background/95 backdrop-blur-sm border-t border-border transition-all duration-300 ease-out motion-reduce:transition-none ${
              qty > 0
                ? "opacity-100 translate-y-0"
                : isEditorial
                  ? "opacity-100 translate-y-0 md:opacity-0 md:translate-y-full md:group-hover:opacity-100 md:group-hover:translate-y-0 md:group-focus-within:opacity-100 md:group-focus-within:translate-y-0 [@media(hover:none)]:!opacity-100 [@media(hover:none)]:!translate-y-0"
                  : "opacity-0 translate-y-full group-hover:opacity-100 group-hover:translate-y-0 group-focus-within:opacity-100 group-focus-within:translate-y-0 [@media(hover:none)]:opacity-100 [@media(hover:none)]:translate-y-0"
            }`}
          >
            <AnimatePresence mode="wait" initial={false}>
              {qty > 0 ? (
                <motion.div
                  key="in-bag"
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
                  transition={{ duration: 0.2, ease: LUXURY_EASE }}
                  className="flex items-center justify-between px-4 py-2"
                >
                  <span className="text-[10px] uppercase tracking-widest font-medium">In Bag</span>
                  <div className="flex items-center gap-4 bg-background border border-border px-2 py-1">
                    <button
                      type="button"
                      aria-label={`Decrease quantity of ${product.name}`}
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        if (qty === 1) removeFromCart(product.id);
                        else updateQty(product.id, cartItem!.size || "Free Size", qty - 1);
                      }}
                      className="p-1 hover:text-gold active:scale-90 transition-all cursor-pointer"
                    >
                      <Minus className="h-3 w-3" />
                    </button>
                    <motion.span
                      key={qty}
                      initial={prefersReducedMotion ? false : { scale: 1.25 }}
                      animate={{ scale: 1 }}
                      transition={{ type: "spring", stiffness: 450, damping: 20 }}
                      className="text-xs font-medium w-4 text-center tabular-nums"
                    >
                      {qty}
                    </motion.span>
                    <button
                      type="button"
                      aria-label={`Increase quantity of ${product.name}`}
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        updateQty(product.id, cartItem!.size || "Free Size", qty + 1);
                      }}
                      className="p-1 hover:text-gold active:scale-90 transition-all cursor-pointer"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>
                </motion.div>
              ) : (
                <motion.button
                  key="add-to-bag"
                  type="button"
                  initial={prefersReducedMotion ? false : { opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.18 }}
                  whileTap={prefersReducedMotion ? undefined : { scale: 0.98 }}
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    if (!product.inStock) return;
                    addToCart(product, "Free Size", 1);
                    if (wishlistMode && isWished) {
                      toggleWishlist(product);
                      toast.success("Moved to bag & removed from wishlist");
                    } else {
                      toast.success("Added to bag");
                    }
                  }}
                  disabled={!product.inStock}
                  className="w-full bg-foreground py-3 text-[10px] uppercase tracking-[0.2em] text-background font-medium hover:bg-gold hover:text-gold-foreground transition-colors duration-200 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  {product.inStock ? "Add to Bag" : "Sold Out"}
                </motion.button>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* Info */}
        <div className="mt-4 space-y-1">
          <p
            className={`text-[10px] uppercase tracking-[0.15em] text-muted-foreground ${
              isEditorial
                ? "transition-colors duration-300 [@media(hover:hover)]:group-hover:text-foreground/80 motion-reduce:transition-none"
                : ""
            }`}
          >
            {product.collection?.name || product.fabric}
          </p>
          <Link href={`/product/${product.slug}`} className="block group/title">
            <h3
              className={`font-display text-base leading-snug hover:text-gold transition-colors duration-300 line-clamp-2 min-h-[2rem] flex items-start mb-1 ${
                isEditorial
                  ? "[@media(hover:hover)]:group-hover:translate-x-0.5 transition-transform duration-300 motion-reduce:transition-none motion-reduce:transform-none"
                  : ""
              }`}
            >
              {product.name}
            </h3>
          </Link>
          <div className="flex items-center gap-1 mb-1 h-4">
            <Star
              className={`h-3.5 w-3.5 ${
                avgRating > 0 ? "fill-yellow-400 text-yellow-400" : "text-yellow-400"
              }`}
            />
            <span className="text-[10px] text-muted-foreground font-medium tabular-nums">
              {avgRating > 0 ? `${avgRating.toFixed(1)} (${approvedReviews.length})` : "0.0 (0)"}
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <div className="flex items-baseline gap-2 tabular-nums">
              <span
                className={`text-sm font-semibold ${
                  isEditorial
                    ? "transition-opacity duration-300 [@media(hover:hover)]:group-hover:opacity-85 motion-reduce:transition-none"
                    : ""
                }`}
              >
                {formatINR(displayPrice)}
              </span>
              {originalPrice && (
                <span className="text-xs text-muted-foreground line-through">
                  {formatINR(originalPrice)}
                </span>
              )}
            </div>
            {!product.inStock && (
              <span className="text-[9px] uppercase tracking-widest text-destructive font-semibold">
                Sold Out
              </span>
            )}
          </div>

          {/* Subtle editorial hairline accent for Best Sellers */}
          {isBestsellerHighlight && (
            <div aria-hidden="true" className="pt-2 overflow-hidden">
              <div className="h-px w-full bg-border relative">
                <div className="absolute inset-0 bg-foreground origin-left scale-x-0 transition-transform duration-500 ease-out [@media(hover:hover)]:group-hover:scale-x-100 motion-reduce:hidden" />
              </div>
            </div>
          )}
        </div>
      </article>
    </Tilt3DCard>
  );
}
