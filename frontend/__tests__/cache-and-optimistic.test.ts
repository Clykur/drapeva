import { describe, it, expect, vi, beforeEach } from "vitest";
import { cachedFetch, clearAllCache, invalidateCache } from "@/lib/cache";

const toastErrorMock = vi.fn();
const wishlistAddMock = vi.fn();
const wishlistRemoveMock = vi.fn();

vi.mock("sonner", () => ({
  toast: {
    error: (...args: unknown[]) => toastErrorMock(...args),
    success: vi.fn(),
  },
}));

vi.mock("@/lib/api", () => ({
  cartApi: {
    get: vi.fn(async () => []),
    upsert: vi.fn(async () => {}),
    upsertMany: vi.fn(async () => {}),
    remove: vi.fn(async () => {}),
    removeAllSizes: vi.fn(async () => {}),
    clear: vi.fn(async () => {}),
  },
  wishlistApi: {
    get: vi.fn(async () => []),
    add: (...args: unknown[]) => wishlistAddMock(...args),
    addMany: vi.fn(async () => {}),
    remove: (...args: unknown[]) => wishlistRemoveMock(...args),
  },
}));

vi.mock("@/lib/auth-store", () => ({
  useAuth: {
    getState: () => ({ user: { id: "user-1" } }),
  },
}));

describe("Client TTL Cache & Invalidation", () => {
  beforeEach(() => {
    clearAllCache();
  });

  it("caches values and deduplicates concurrent inflight fetches", async () => {
    let calls = 0;
    const fetcher = async () => {
      calls += 1;
      await new Promise((r) => setTimeout(r, 10));
      return [{ key: "store_name", value: "Drapeva" }];
    };

    const [a, b] = await Promise.all([
      cachedFetch("settings:all", fetcher, { ttlMs: 60_000 }),
      cachedFetch("settings:all", fetcher, { ttlMs: 60_000 }),
    ]);

    expect(calls).toBe(1);
    expect(a).toEqual(b);

    const c = await cachedFetch("settings:all", fetcher, { ttlMs: 60_000 });
    expect(calls).toBe(1);
    expect(c).toEqual(a);
  });

  it("invalidates entries by prefix when data is edited", async () => {
    let calls = 0;
    const fetcher = async () => {
      calls += 1;
      return [{ id: "1", name: `Category v${calls}` }];
    };

    const first = await cachedFetch("categories:active", fetcher, { ttlMs: 60_000 });
    expect(first[0].name).toBe("Category v1");

    invalidateCache("categories:");

    const second = await cachedFetch("categories:active", fetcher, { ttlMs: 60_000 });
    expect(calls).toBe(2);
    expect(second[0].name).toBe("Category v2");
  });

  it("re-fetches after TTL expiration", async () => {
    vi.useFakeTimers();
    let calls = 0;
    const fetcher = async () => {
      calls += 1;
      return { count: calls };
    };

    const r1 = await cachedFetch("collections:active", fetcher, { ttlMs: 1000 });
    expect(r1.count).toBe(1);

    vi.advanceTimersByTime(1500);

    const r2 = await cachedFetch("collections:active", fetcher, { ttlMs: 1000 });
    expect(r2.count).toBe(2);
    vi.useRealTimers();
  });
});

describe("Optimistic UI Rollback", () => {
  beforeEach(() => {
    toastErrorMock.mockReset();
    wishlistAddMock.mockReset();
    wishlistRemoveMock.mockReset();
  });

  it("updates wishlist immediately and rolls back with toast error when request fails", async () => {
    wishlistAddMock.mockRejectedValueOnce(new Error("Network error"));
    const { useShop } = await import("@/lib/store");
    useShop.getState().clearLocalState();

    const sampleProduct = {
      id: "prod-1",
      product_code: "DE-KCS-MRN-0001",
      name: "Kanjivaram Silk Saree",
      slug: "kanjivaram-silk-saree",
      description: "Pure silk",
      price: 12000,
      sale_price: null,
      category_id: null,
      collection_id: null,
      fabric: "Kanjivaram",
      color: "Maroon",
      stock_quantity: 5,
      is_featured: true,
      is_bestseller: false,
      is_new_arrival: false,
      seo_title: null,
      seo_description: null,
      created_at: "",
      updated_at: "",
      images: [],
      category: null,
      collection: null,
      image: "/images/saree_wedding.png",
      gallery: ["/images/saree_wedding.png"],
      inStock: true,
    };

    // Immediate optimistic update
    useShop.getState().toggleWishlist(sampleProduct);
    expect(useShop.getState().wishlist).toContain("prod-1");
    expect(useShop.getState().wishlistItems).toHaveLength(1);

    // Wait for dynamic imports & background promise rejection rollback
    await new Promise((r) => setTimeout(r, 50));

    expect(wishlistAddMock).toHaveBeenCalledWith("user-1", "prod-1");
    expect(useShop.getState().wishlist).not.toContain("prod-1");
    expect(useShop.getState().wishlistItems).toHaveLength(0);
    expect(toastErrorMock).toHaveBeenCalledWith("Failed to update wishlist. Changes reverted.");
  });
});
