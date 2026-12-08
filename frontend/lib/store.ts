import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Product, CartItem } from "./types";
import { normalizeProduct } from "./types";
import { cartApi, wishlistApi } from "./api";

type ShopState = {
  cart: CartItem[];
  wishlist: string[];
  wishlistItems: Product[];
  cartOpen: boolean;
  quickView: Product | null;
  addToCart: (product: Product, size?: string, qty?: number) => void;
  removeFromCart: (id: string, size?: string) => void;
  updateQty: (id: string, size: string, qty: number) => void;
  toggleWishlist: (product: Product) => void;
  openCart: () => void;
  closeCart: () => void;
  setQuickView: (p: Product | null) => void;
  clearCart: () => void;
  clearWishlist: () => void;
  clearLocalState: () => void;
  syncWithDatabase: () => Promise<void>;
};

// Module-level lock to prevent concurrent sync calls
let _isSyncing = false;

export const useShop = create<ShopState>()(
  persist(
    (set, get) => ({
      cart: [],
      wishlist: [],
      wishlistItems: [],
      cartOpen: false,
      quickView: null,
      addToCart: (product, size = "Free Size", qty = 1) =>
        set((s) => {
          const prevCart = s.cart;
          const existing = s.cart.find((c) => c.product.id === product.id && c.size === size);
          const currentQty = existing ? existing.qty : 0;
          const maxStock = product.stock_quantity;

          if (currentQty + qty > maxStock) {
            import("sonner").then(({ toast }) => {
              toast.error(`Only ${maxStock} units are available in stock.`);
            });
            qty = maxStock - currentQty;
            if (qty <= 0) {
              return {};
            }
          }

          const cart = existing
            ? s.cart.map((c) => (c === existing ? { ...c, qty: c.qty + qty } : c))
            : [...s.cart, { product, size, qty }];

          import("./auth-store").then(({ useAuth }) => {
            const user = useAuth.getState().user;
            if (user) {
              const item = cart.find((c) => c.product.id === product.id && c.size === size);
              if (item) {
                cartApi.upsert(user.id, product.id, item.qty, size).catch((err) => {
                  console.error(err);
                  set({ cart: prevCart });
                  import("sonner").then(({ toast }) => {
                    toast.error("Could not save item to your bag. Changes reverted.");
                  });
                });
              }
            }
          });

          return { cart };
        }),
      removeFromCart: (id, size) =>
        set((s) => {
          const prevCart = s.cart;
          const cart = s.cart.filter(
            (c) => !(c.product.id === id && (size === undefined || c.size === size)),
          );

          import("./auth-store").then(({ useAuth }) => {
            const user = useAuth.getState().user;
            if (user) {
              const req =
                size !== undefined
                  ? cartApi.remove(user.id, id, size)
                  : cartApi.removeAllSizes(user.id, id);
              req.catch((err) => {
                console.error(err);
                set({ cart: prevCart });
                import("sonner").then(({ toast }) => {
                  toast.error("Could not remove item from your bag. Changes reverted.");
                });
              });
            }
          });

          return { cart };
        }),
      updateQty: (id, size, qty) =>
        set((s) => {
          const prevCart = s.cart;
          const item = s.cart.find((c) => c.product.id === id && c.size === size);
          if (item && qty > item.product.stock_quantity) {
            import("sonner").then(({ toast }) => {
              toast.error(`Only ${item.product.stock_quantity} units are available in stock.`);
            });
            qty = item.product.stock_quantity;
          }
          const cart = s.cart
            .map((c) => (c.product.id === id && c.size === size ? { ...c, qty } : c))
            .filter((c) => c.qty > 0);

          import("./auth-store").then(({ useAuth }) => {
            const user = useAuth.getState().user;
            if (user) {
              const req =
                qty > 0
                  ? cartApi.upsert(user.id, id, qty, size)
                  : cartApi.remove(user.id, id, size);
              req.catch((err) => {
                console.error(err);
                set({ cart: prevCart });
                import("sonner").then(({ toast }) => {
                  toast.error("Could not update bag quantity. Changes reverted.");
                });
              });
            }
          });

          return { cart };
        }),
      toggleWishlist: (product) =>
        set((s) => {
          const isWishlisted = s.wishlist.includes(product.id);
          const wishlist = isWishlisted
            ? s.wishlist.filter((w) => w !== product.id)
            : [...s.wishlist.filter((w) => w !== product.id), product.id];
          const wishlistItems = isWishlisted
            ? s.wishlistItems.filter((w) => w.id !== product.id)
            : [...s.wishlistItems.filter((w) => w.id !== product.id), product];

          import("./auth-store").then(({ useAuth }) => {
            const user = useAuth.getState().user;
            if (user) {
              const req = isWishlisted
                ? wishlistApi.remove(user.id, product.id)
                : wishlistApi.add(user.id, product.id);
              req.catch((err) => {
                console.error(err);
                set((curr) => ({
                  wishlist: isWishlisted
                    ? Array.from(new Set([...curr.wishlist, product.id]))
                    : curr.wishlist.filter((w) => w !== product.id),
                  wishlistItems: isWishlisted
                    ? curr.wishlistItems.some((w) => w.id === product.id)
                      ? curr.wishlistItems
                      : [...curr.wishlistItems, product]
                    : curr.wishlistItems.filter((w) => w.id !== product.id),
                }));
                import("sonner").then(({ toast }) => {
                  toast.error("Failed to update wishlist. Changes reverted.");
                });
              });
            }
          });

          return { wishlist, wishlistItems };
        }),
      openCart: () => set({ cartOpen: true }),
      closeCart: () => set({ cartOpen: false }),
      setQuickView: (p) => set({ quickView: p }),
      clearCart: () => {
        set({ cart: [] });
        import("./auth-store").then(({ useAuth }) => {
          const user = useAuth.getState().user;
          if (user) {
            cartApi.clear(user.id).catch(console.error);
          }
        });
      },
      clearWishlist: () => set({ wishlist: [], wishlistItems: [] }),
      // Used on logout/session expiry: clears local UI state without deleting persisted DB cart
      clearLocalState: () =>
        set({ cart: [], wishlist: [], wishlistItems: [], cartOpen: false, quickView: null }),
      syncWithDatabase: async () => {
        if (_isSyncing) return;
        _isSyncing = true;

        try {
          const { useAuth } = await import("./auth-store");
          const user = useAuth.getState().user;
          if (!user) return;

          // ---- 1. Sync Cart (batched) ----
          const dbCartItems = (await cartApi.get(user.id)) as any[];
          const localCart = get().cart;

          if (localCart.length > 0) {
            const dbCartMap = new Map<string, any>();
            for (const item of dbCartItems) {
              dbCartMap.set(`${item.product_id}:${item.size}`, item);
            }
            const upserts = localCart.map((localItem) => {
              const dbItem = dbCartMap.get(`${localItem.product.id}:${localItem.size}`);
              return {
                productId: localItem.product.id,
                quantity: dbItem ? Math.max(dbItem.quantity, localItem.qty) : localItem.qty,
                size: localItem.size,
              };
            });
            await cartApi.upsertMany(user.id, upserts);
          }

          const finalDbCartItems =
            localCart.length > 0 ? ((await cartApi.get(user.id)) as any[]) : dbCartItems;
          const mergedCart = finalDbCartItems
            .filter((item) => item.product)
            .map((item) => ({
              product: normalizeProduct({
                ...item.product,
                images: item.product?.images || [],
              } as any),
              size: item.size,
              qty: item.quantity,
            }));

          // ---- 2. Sync Wishlist (batched) ----
          const dbWishlistItems = (await wishlistApi.get(user.id)) as any[];
          const dbWishlistIds = new Set(dbWishlistItems.map((item: any) => item.product_id));
          const localWishlist = get().wishlist;
          const missingWishlistIds = localWishlist.filter((localId) => !dbWishlistIds.has(localId));

          if (missingWishlistIds.length > 0) {
            await wishlistApi.addMany(user.id, missingWishlistIds);
          }

          const finalDbWishlistItems =
            missingWishlistIds.length > 0
              ? ((await wishlistApi.get(user.id)) as any[])
              : dbWishlistItems;
          const mergedWishlist = finalDbWishlistItems.map((item) => item.product_id);
          const mergedWishlistItems = finalDbWishlistItems
            .filter((item) => item.product)
            .map((item) =>
              normalizeProduct({
                ...item.product,
                images: item.product?.images || [],
              } as any),
            );

          set({ cart: mergedCart, wishlist: mergedWishlist, wishlistItems: mergedWishlistItems });
        } catch (err) {
          console.error("Error syncing cart/wishlist with database:", err);
        } finally {
          _isSyncing = false;
        }
      },
    }),
    {
      name: "drapeva-shop",
      partialize: (state) => ({
        cart: state.cart,
        wishlist: state.wishlist,
        wishlistItems: state.wishlistItems,
      }),
    },
  ),
);

export const cartTotal = (cart: CartItem[]) =>
  cart.reduce((s, c) => s + (c.product.sale_price || c.product.price) * c.qty, 0);
export const cartCount = (cart: CartItem[]) => cart.reduce((s, c) => s + c.qty, 0);
