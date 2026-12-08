import { create } from "zustand";
import { persist } from "zustand/middleware";
import { productsApi } from "./api";
import type { Product } from "./types";

type ProductsState = {
  products: Product[];
  bestsellers: Product[];
  newArrivals: Product[];
  featured: Product[];
  lastFetched: number | null;
  loading: boolean;
  error: string | null;
  fetchProducts: (force?: boolean) => Promise<Product[]>;
  fetchBestsellers: (limit?: number, force?: boolean) => Promise<Product[]>;
  fetchNewArrivals: (limit?: number, force?: boolean) => Promise<Product[]>;
  fetchFeatured: (limit?: number, force?: boolean) => Promise<Product[]>;
  invalidate: () => void;
};

let inflightProducts: Promise<Product[]> | null = null;
let inflightBestsellers: Promise<Product[]> | null = null;
let inflightNewArrivals: Promise<Product[]> | null = null;
let inflightFeatured: Promise<Product[]> | null = null;

export const useProductsStore = create<ProductsState>()(
  persist(
    (set, get) => ({
      products: [],
      bestsellers: [],
      newArrivals: [],
      featured: [],
      lastFetched: null,
      loading: false,
      error: null,
      fetchProducts: async (force = false) => {
        const { products, lastFetched } = get();
        if (
          !force &&
          products.length > 0 &&
          lastFetched &&
          Date.now() - lastFetched < 5 * 60 * 1000
        ) {
          return products;
        }
        if (inflightProducts) return inflightProducts;

        set({ loading: true, error: null });
        inflightProducts = (async () => {
          try {
            const list = await productsApi.list();
            set({ products: list, lastFetched: Date.now(), loading: false, error: null });
            return list;
          } catch (err) {
            set({
              loading: false,
              error: err instanceof Error ? err.message : "Failed to load products",
            });
            throw err;
          } finally {
            inflightProducts = null;
          }
        })();
        return inflightProducts;
      },
      fetchBestsellers: async (limit = 8, force = false) => {
        const { bestsellers, lastFetched } = get();
        if (
          !force &&
          bestsellers.length >= limit &&
          lastFetched &&
          Date.now() - lastFetched < 5 * 60 * 1000
        ) {
          return bestsellers.slice(0, limit);
        }
        if (inflightBestsellers) return inflightBestsellers;

        set({ loading: true, error: null });
        inflightBestsellers = (async () => {
          try {
            const list = await productsApi.getBestsellers(limit);
            set((state) => {
              const merged = [...list];
              state.bestsellers.forEach((item) => {
                if (!merged.find((m) => m.id === item.id)) {
                  merged.push(item);
                }
              });
              return { bestsellers: merged, loading: false, error: null };
            });
            return list;
          } catch (err) {
            set({
              loading: false,
              error: err instanceof Error ? err.message : "Failed to load bestsellers",
            });
            throw err;
          } finally {
            inflightBestsellers = null;
          }
        })();
        return inflightBestsellers;
      },
      fetchNewArrivals: async (limit = 8, force = false) => {
        const { newArrivals, lastFetched } = get();
        if (
          !force &&
          newArrivals.length >= limit &&
          lastFetched &&
          Date.now() - lastFetched < 5 * 60 * 1000
        ) {
          return newArrivals.slice(0, limit);
        }
        if (inflightNewArrivals) return inflightNewArrivals;

        set({ loading: true, error: null });
        inflightNewArrivals = (async () => {
          try {
            const list = await productsApi.getNewArrivals(limit);
            set((state) => {
              const merged = [...list];
              state.newArrivals.forEach((item) => {
                if (!merged.find((m) => m.id === item.id)) {
                  merged.push(item);
                }
              });
              return { newArrivals: merged, loading: false, error: null };
            });
            return list;
          } catch (err) {
            set({
              loading: false,
              error: err instanceof Error ? err.message : "Failed to load new arrivals",
            });
            throw err;
          } finally {
            inflightNewArrivals = null;
          }
        })();
        return inflightNewArrivals;
      },
      fetchFeatured: async (limit = 8, force = false) => {
        const { featured, lastFetched } = get();
        if (
          !force &&
          featured.length >= limit &&
          lastFetched &&
          Date.now() - lastFetched < 5 * 60 * 1000
        ) {
          return featured.slice(0, limit);
        }
        if (inflightFeatured) return inflightFeatured;

        set({ loading: true, error: null });
        inflightFeatured = (async () => {
          try {
            const list = await productsApi.getFeatured(limit);
            set((state) => {
              const merged = [...list];
              state.featured.forEach((item) => {
                if (!merged.find((m) => m.id === item.id)) {
                  merged.push(item);
                }
              });
              return { featured: merged, loading: false, error: null };
            });
            return list;
          } catch (err) {
            set({
              loading: false,
              error: err instanceof Error ? err.message : "Failed to load featured products",
            });
            throw err;
          } finally {
            inflightFeatured = null;
          }
        })();
        return inflightFeatured;
      },
      invalidate: () => {
        set({ lastFetched: null });
      },
    }),
    {
      name: "drapeva-products",
      // Never persist transient loading or error flags
      partialize: (state) => ({
        products: state.products,
        bestsellers: state.bestsellers,
        newArrivals: state.newArrivals,
        featured: state.featured,
        lastFetched: state.lastFetched,
      }),
    },
  ),
);
