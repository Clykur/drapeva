"use client";

import { X, Minus, Plus, ShoppingBag } from "lucide-react";
import { useEffect } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useShop, cartTotal } from "@/lib/store";
import { formatINR } from "@/lib/products";
import { useCheckoutStore } from "@/lib/checkout-store";
import { LUXURY_EASE, MagneticWrapper } from "@/components/motion/motion-primitives";

export function CartDrawer() {
  const cartOpen = useShop((s) => s.cartOpen);
  const closeCart = useShop((s) => s.closeCart);
  const cart = useShop((s) => s.cart);
  const updateQty = useShop((s) => s.updateQty);
  const removeFromCart = useShop((s) => s.removeFromCart);
  const resetCheckout = useCheckoutStore((s) => s.resetCheckout);
  const prefersReducedMotion = Boolean(useReducedMotion());

  useEffect(() => {
    document.body.style.overflow = cartOpen ? "hidden" : "";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && cartOpen) {
        closeCart();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [cartOpen, closeCart]);

  const total = cartTotal(cart);

  return (
    <AnimatePresence>
      {cartOpen && (
        <div
          className="fixed inset-0 z-50"
          role="dialog"
          aria-modal="true"
          aria-label="Shopping Bag"
        >
          <motion.div
            key="cart-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.28, ease: "easeOut" }}
            className="absolute inset-0 bg-ink/40 backdrop-blur-[2px]"
            onClick={closeCart}
          />
          <motion.aside
            key="cart-drawer"
            initial={prefersReducedMotion ? false : { x: "100%" }}
            animate={{ x: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { x: "100%" }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.4, ease: LUXURY_EASE }}
            className="absolute inset-y-0 right-0 grid w-full max-w-md grid-rows-[auto_minmax(0,1fr)_auto] bg-background shadow-2xl overflow-hidden"
          >
            <header className="flex items-center justify-between border-b border-border px-6 py-5">
              <div>
                <p className="eyebrow">Your bag</p>
                <h3 className="font-display text-xl">
                  {cart.length} {cart.length === 1 ? "item" : "items"}
                </h3>
              </div>
              <button
                type="button"
                onClick={closeCart}
                aria-label="Close"
                className="p-2 hover:opacity-70 active:scale-90 transition-all cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </header>

            <div
              className="flex-1 overflow-y-auto overscroll-contain px-6 py-6 hide-scrollbar"
              style={{ WebkitOverflowScrolling: "touch" }}
              data-lenis-prevent="true"
            >
              {cart.length === 0 ? (
                <motion.div
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.35, ease: LUXURY_EASE }}
                  className="flex h-full flex-col items-center justify-center text-center"
                >
                  <ShoppingBag className="h-10 w-10 text-muted-foreground" />
                  <p className="mt-4 font-display text-xl">Your bag is empty</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Let's find you something beautiful.
                  </p>
                  <Link
                    href="/collections?category=all"
                    onClick={closeCart}
                    className="mt-6 border-b border-foreground pb-1 eyebrow hover:opacity-70 transition-opacity"
                  >
                    Browse Shop
                  </Link>
                </motion.div>
              ) : (
                <ul className="divide-y divide-border">
                  <AnimatePresence initial={false}>
                    {cart.map((item) => (
                      <motion.li
                        key={item.product.id + item.size}
                        layout={!prefersReducedMotion}
                        initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={
                          prefersReducedMotion ? { opacity: 0 } : { opacity: 0, x: 24, height: 0 }
                        }
                        transition={{
                          duration: prefersReducedMotion ? 0 : 0.28,
                          ease: LUXURY_EASE,
                        }}
                        className="flex gap-4 py-5"
                      >
                        <img
                          src={item.product.image}
                          alt={item.product.name}
                          width={80}
                          height={112}
                          loading="lazy"
                          decoding="async"
                          className="h-28 w-20 shrink-0 object-cover"
                        />
                        <div className="flex flex-1 flex-col">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="eyebrow text-[0.6rem]">{item.product.product_code}</p>
                              <p className="mt-1 font-display text-base leading-tight">
                                {item.product.name}
                              </p>
                            </div>
                            <p className="text-sm tabular-nums">
                              {formatINR(item.product.price * item.qty)}
                            </p>
                          </div>
                          <div className="mt-auto flex items-center justify-between">
                            <div className="inline-flex items-center border border-border">
                              <button
                                type="button"
                                className="grid h-8 w-8 place-items-center hover:text-gold active:scale-90 transition-all cursor-pointer"
                                onClick={() => updateQty(item.product.id, item.size, item.qty - 1)}
                                aria-label="Decrease"
                              >
                                <Minus className="h-3.5 w-3.5" />
                              </button>
                              <motion.span
                                key={item.qty}
                                initial={prefersReducedMotion ? false : { scale: 1.2 }}
                                animate={{ scale: 1 }}
                                transition={{ type: "spring", stiffness: 450, damping: 20 }}
                                className="w-7 text-center text-sm tabular-nums"
                              >
                                {item.qty}
                              </motion.span>
                              <button
                                type="button"
                                className="grid h-8 w-8 place-items-center hover:text-gold active:scale-90 transition-all cursor-pointer"
                                onClick={() => updateQty(item.product.id, item.size, item.qty + 1)}
                                aria-label="Increase"
                              >
                                <Plus className="h-3.5 w-3.5" />
                              </button>
                            </div>
                            <button
                              type="button"
                              onClick={() => removeFromCart(item.product.id)}
                              className="text-xs uppercase tracking-[0.2em] text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                      </motion.li>
                    ))}
                  </AnimatePresence>
                </ul>
              )}
            </div>

            {cart.length > 0 && (
              <footer className="border-t border-border p-6 bg-background">
                <div className="flex items-baseline justify-between">
                  <span className="eyebrow">Subtotal</span>
                  <span className="font-display text-2xl tabular-nums">{formatINR(total)}</span>
                </div>
                <p className="mt-2 text-xs text-muted-foreground">
                  Shipping & taxes calculated at checkout.
                </p>
                <MagneticWrapper strength={0.14} className="mt-5 w-full">
                  <Link
                    href="/checkout"
                    onClick={() => {
                      resetCheckout();
                      closeCart();
                    }}
                    className="inline-flex w-full items-center justify-center bg-foreground py-4 text-xs font-medium tracking-[0.25em] uppercase text-background transition-colors hover:bg-gold hover:text-gold-foreground"
                  >
                    Secure checkout
                  </Link>
                </MagneticWrapper>
                <button
                  type="button"
                  onClick={closeCart}
                  className="mt-3 w-full text-center text-xs uppercase tracking-[0.2em] text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                >
                  Continue shopping
                </button>
              </footer>
            )}
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
