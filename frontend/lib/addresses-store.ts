import { create } from "zustand";
import { addressesApi } from "./api";
import type { CustomerAddress } from "./types";

type AddressesState = {
  addresses: CustomerAddress[];
  ownerUserId: string | null;
  loading: boolean;
  error: string | null;
  fetchAddresses: (userId: string, force?: boolean) => Promise<CustomerAddress[]>;
  addAddress: (
    address: Omit<CustomerAddress, "id" | "created_at" | "updated_at">,
  ) => Promise<CustomerAddress>;
  updateAddress: (id: string, address: Partial<CustomerAddress>) => Promise<void>;
  deleteAddress: (id: string) => Promise<void>;
  setDefaultAddress: (id: string, userId: string) => Promise<void>;
  clearAddresses: () => void;
};

// In-memory only (not persisted in localStorage) to prevent stale PII across users/sessions
export const useAddressesStore = create<AddressesState>()((set, get) => ({
  addresses: [],
  ownerUserId: null,
  loading: false,
  error: null,
  clearAddresses: () => set({ addresses: [], ownerUserId: null, loading: false, error: null }),
  fetchAddresses: async (userId, force = false) => {
    const { addresses, ownerUserId } = get();
    if (!force && ownerUserId === userId && addresses.length > 0) {
      return addresses;
    }
    set({ loading: true, error: null });
    try {
      const list = await addressesApi.list(userId);
      set({ addresses: list, ownerUserId: userId, loading: false, error: null });
      return list;
    } catch (err) {
      set({
        loading: false,
        error: err instanceof Error ? err.message : "Failed to load saved addresses",
      });
      throw err;
    }
  },
  addAddress: async (addr) => {
    const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const tempAddress: CustomerAddress = {
      id: tempId,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      ...addr,
    };
    set((s) => ({ addresses: [tempAddress, ...s.addresses], ownerUserId: addr.user_id }));

    try {
      const inserted = await addressesApi.create(addr);
      set((s) => ({
        addresses: s.addresses.map((a) => (a.id === tempId ? inserted : a)),
      }));
      return inserted;
    } catch (err) {
      set((s) => ({ addresses: s.addresses.filter((a) => a.id !== tempId) }));
      throw err;
    }
  },
  updateAddress: async (id, addr) => {
    const prevAddresses = get().addresses;
    set((s) => ({
      addresses: s.addresses.map((a) => (a.id === id ? { ...a, ...addr } : a)),
    }));

    try {
      await addressesApi.update(id, addr);
    } catch (err) {
      set({ addresses: prevAddresses });
      throw err;
    }
  },
  deleteAddress: async (id) => {
    const prevAddresses = get().addresses;
    set((s) => ({ addresses: s.addresses.filter((a) => a.id !== id) }));

    try {
      await addressesApi.delete(id);
    } catch (err) {
      set({ addresses: prevAddresses });
      throw err;
    }
  },
  setDefaultAddress: async (id, userId) => {
    const prevAddresses = get().addresses;
    set((s) => ({
      addresses: s.addresses.map((a) => ({
        ...a,
        is_default: a.id === id,
      })),
    }));

    try {
      await addressesApi.setDefault(id, userId);
    } catch (err) {
      set({ addresses: prevAddresses });
      throw err;
    }
  },
}));
