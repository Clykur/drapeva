"use client";

import { useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AdminLayout } from "@/components/admin/admin-layout";
import { settingsApi } from "@/lib/api";
import { Settings, Save, RefreshCw, ShieldAlert } from "lucide-react";

export default function AdminSettings() {
  const qc = useQueryClient();
  const [storeName, setStoreName] = useState("");
  const [storeTagline, setStoreTagline] = useState("");
  const [whatsappNumber, setWhatsappNumber] = useState("");
  const [freeShippingThreshold, setFreeShippingThreshold] = useState<number>(0);
  const [shippingCost, setShippingCost] = useState<number>(0);
  const [taxRate, setTaxRate] = useState<number>(0);
  const [storeLat, setStoreLat] = useState<number>(12.9043695);
  const [storeLng, setStoreLng] = useState<number>(77.7157816);

  const {
    data: settings = [],
    isLoading,
    refetch,
  } = useQuery({
    queryKey: ["admin-settings"],
    queryFn: settingsApi.getSettings,
    staleTime: 30 * 60 * 1000,
  });

  const updateSettingsMut = useMutation({
    mutationFn: (data: Record<string, any>) => settingsApi.updateSettings(data),
    onMutate: async (newData) => {
      await qc.cancelQueries({ queryKey: ["admin-settings"] });
      await qc.cancelQueries({ queryKey: ["site-settings"] });
      const prevAdmin = qc.getQueryData<any[]>(["admin-settings"]);
      const prevSite = qc.getQueryData<any[]>(["site-settings"]);

      const applyOptimistic = (old: any[] = []) => {
        const map = new Map(old.map((item) => [item.key, item]));
        const now = new Date().toISOString();
        for (const [key, value] of Object.entries(newData)) {
          map.set(key, { key, value, updated_at: now });
        }
        return Array.from(map.values());
      };

      qc.setQueryData(["admin-settings"], applyOptimistic);
      qc.setQueryData(["site-settings"], applyOptimistic);
      toast.success("Store settings updated successfully");

      return { prevAdmin, prevSite };
    },
    onError: (err: any, _vars, context) => {
      if (context?.prevAdmin) {
        qc.setQueryData(["admin-settings"], context.prevAdmin);
      }
      if (context?.prevSite) {
        qc.setQueryData(["site-settings"], context.prevSite);
      }
      toast.error(err?.message || "Failed to update settings. Changes reverted.");
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ["admin-settings"] });
      qc.invalidateQueries({ queryKey: ["site-settings"] });
    },
  });

  // Load values into local state when query completes
  useEffect(() => {
    if (settings.length > 0) {
      const getVal = (key: string, fallback: any) => {
        const item = settings.find((s) => s.key === key);
        return item && item.value !== undefined ? item.value : fallback;
      };

      setStoreName(getVal("store_name", ""));
      setStoreTagline(getVal("store_tagline", ""));
      setWhatsappNumber(getVal("whatsapp_number", ""));
      setFreeShippingThreshold(Number(getVal("free_shipping_threshold", 0)));
      setShippingCost(Number(getVal("shipping_cost", 0)));
      setTaxRate(Number(getVal("tax_rate", 0)));
      setStoreLat(Number(getVal("store_latitude", 12.9043695)));
      setStoreLng(Number(getVal("store_longitude", 77.7157816)));
    }
  }, [settings]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!storeName) return toast.error("Store Name is required");

    updateSettingsMut.mutate({
      store_name: storeName,
      store_tagline: storeTagline,
      whatsapp_number: whatsappNumber,
      free_shipping_threshold: Number(freeShippingThreshold),
      shipping_cost: Number(shippingCost),
      tax_rate: Number(taxRate),
      store_latitude: Number(storeLat),
      store_longitude: Number(storeLng),
    });
  };

  return (
    <AdminLayout
      title="Store Settings"
      subtitle="Configure global parameters, checkout settings, and WhatsApp connections"
      actions={
        <button
          onClick={handleSubmit}
          disabled={updateSettingsMut.isPending || isLoading}
          className="inline-flex items-center gap-2 bg-foreground text-background px-5 py-2.5 text-xs uppercase tracking-widest hover:bg-gold hover:text-gold-foreground transition-all cursor-pointer disabled:opacity-50"
        >
          {updateSettingsMut.isPending ? (
            <RefreshCw className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Save className="h-3.5 w-3.5" />
          )}
          {updateSettingsMut.isPending ? "Saving..." : "Save Settings"}
        </button>
      }
    >
      {isLoading ? (
        <div className="flex justify-center py-24">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-gold border-t-transparent" />
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-8 w-full">
          {/* Brand Settings */}
          <div className="bg-white rounded-xl border border-border shadow-sm overflow-hidden">
            <div className="border-b border-border bg-gray-50/50 px-6 py-4 flex items-center gap-2">
              <Settings className="h-5 w-5 text-gold" />
              <h3 className="font-semibold text-lg">General Branding</h3>
            </div>
            <div className="p-6 space-y-6">
              <div className="grid gap-6 sm:grid-cols-2">
                <label className="block">
                  <span className="text-sm font-medium text-gray-700 mb-1.5 block">
                    Store Name *
                  </span>
                  <input
                    value={storeName}
                    onChange={(e) => setStoreName(e.target.value)}
                    required
                    className="w-full border border-gray-300 bg-white px-4 py-2.5 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-gold/30 focus:border-gold transition-all"
                    placeholder="e.g. Drapeva"
                  />
                </label>
                <label className="block">
                  <span className="text-sm font-medium text-gray-700 mb-1.5 block">
                    WhatsApp Number
                  </span>
                  <input
                    value={whatsappNumber}
                    onChange={(e) => setWhatsappNumber(e.target.value)}
                    className="w-full border border-gray-300 bg-white px-4 py-2.5 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-gold/30 focus:border-gold transition-all"
                    placeholder="e.g. +918123045318"
                  />
                </label>
              </div>
              <label className="block">
                <span className="text-sm font-medium text-gray-700 mb-1.5 block">
                  Store Tagline
                </span>
                <input
                  value={storeTagline}
                  onChange={(e) => setStoreTagline(e.target.value)}
                  className="w-full border border-gray-300 bg-white px-4 py-2.5 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-gold/30 focus:border-gold transition-all"
                  placeholder="e.g. Heirloom Indian Silk Sarees"
                />
              </label>
            </div>
          </div>

          {/* Pricing & Checkout Rules */}
          <div className="bg-white rounded-xl border border-border shadow-sm overflow-hidden">
            <div className="border-b border-border bg-gray-50/50 px-6 py-4 flex items-center gap-2">
              <Settings className="h-5 w-5 text-gold" />
              <h3 className="font-semibold text-lg">Shipping & Taxes</h3>
            </div>
            <div className="p-6 space-y-6">
              <div className="grid gap-6 sm:grid-cols-3">
                <label className="block">
                  <span className="text-sm font-medium text-gray-700 mb-1.5 block">
                    Flat Shipping Cost (₹)
                  </span>
                  <input
                    type="number"
                    value={shippingCost}
                    onChange={(e) => setShippingCost(Number(e.target.value))}
                    min={0}
                    className="w-full border border-gray-300 bg-white px-4 py-2.5 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-gold/30 focus:border-gold transition-all"
                    placeholder="e.g. 299"
                  />
                </label>
                <label className="block">
                  <span className="text-sm font-medium text-gray-700 mb-1.5 block">
                    Free Shipping Threshold (₹)
                  </span>
                  <input
                    type="number"
                    value={freeShippingThreshold}
                    onChange={(e) => setFreeShippingThreshold(Number(e.target.value))}
                    min={0}
                    className="w-full border border-gray-300 bg-white px-4 py-2.5 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-gold/30 focus:border-gold transition-all"
                    placeholder="e.g. 5000"
                  />
                </label>
                <label className="block">
                  <span className="text-sm font-medium text-gray-700 mb-1.5 block">
                    GST / Tax Rate (0 to 1)
                  </span>
                  <input
                    type="number"
                    step="0.01"
                    value={taxRate}
                    onChange={(e) => setTaxRate(Number(e.target.value))}
                    min={0}
                    max={1}
                    className="w-full border border-gray-300 bg-white px-4 py-2.5 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-gold/30 focus:border-gold transition-all"
                    placeholder="e.g. 0.05"
                  />
                </label>
              </div>
              <div className="bg-blue-50/50 text-blue-800 text-sm p-4 rounded-lg border border-blue-100 flex items-start gap-3">
                <span className="text-xl">💡</span>
                <p>
                  <strong>GST Tip:</strong> A value of <code>0.05</code> corresponds to a 5% Goods
                  and Services Tax added at checkout. Set to <code>0</code> if your pricing is
                  already tax-inclusive.
                </p>
              </div>
            </div>
          </div>

          {/* Store Location for Distance-Based Shipping */}
          <div className="bg-white rounded-xl border border-border shadow-sm overflow-hidden">
            <div className="border-b border-border bg-gray-50/50 px-6 py-4 flex items-center gap-2">
              <Settings className="h-5 w-5 text-gold" />
              <h3 className="font-semibold text-lg">Store Location</h3>
            </div>
            <div className="p-6 space-y-6">
              <p className="text-sm text-gray-600 leading-relaxed">
                These coordinates are used to automatically calculate the road distance from your
                store to each customer&apos;s delivery address. Distance determines whether{" "}
                <strong>Free Delivery</strong> (≤ 1,000 km) or the flat shipping charge applies.
              </p>
              <div className="grid gap-6 sm:grid-cols-2">
                <label className="block">
                  <span className="text-sm font-medium text-gray-700 mb-1.5 block">
                    Store Latitude
                  </span>
                  <input
                    type="number"
                    step="0.0000001"
                    value={storeLat}
                    onChange={(e) => setStoreLat(Number(e.target.value))}
                    min={-90}
                    max={90}
                    className="w-full border border-gray-300 bg-white px-4 py-2.5 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-gold/30 focus:border-gold transition-all font-mono"
                    placeholder="e.g. 12.9043695"
                  />
                </label>
                <label className="block">
                  <span className="text-sm font-medium text-gray-700 mb-1.5 block">
                    Store Longitude
                  </span>
                  <input
                    type="number"
                    step="0.0000001"
                    value={storeLng}
                    onChange={(e) => setStoreLng(Number(e.target.value))}
                    min={-180}
                    max={180}
                    className="w-full border border-gray-300 bg-white px-4 py-2.5 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-gold/30 focus:border-gold transition-all font-mono"
                    placeholder="e.g. 77.7157816"
                  />
                </label>
              </div>
              <div className="bg-emerald-50/60 text-emerald-800 text-sm p-4 rounded-lg border border-emerald-100 flex items-start gap-3">
                <span className="text-xl">📍</span>
                <p>
                  <strong>Default:</strong> NPS School Road, Chikkabellandur, Karnataka — Lat{" "}
                  <code>12.9043695</code>, Lng <code>77.7157816</code>. You can find precise
                  coordinates for any location at{" "}
                  <a
                    href="https://maps.google.com"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline hover:text-emerald-900"
                  >
                    maps.google.com
                  </a>{" "}
                  (right-click → "What&apos;s here?").
                </p>
              </div>
            </div>
          </div>

          {/* Security Banner */}
          <div className="bg-amber-50 rounded-xl border border-amber-200 p-5 text-amber-800 text-sm flex gap-4 items-start shadow-sm">
            <ShieldAlert className="h-6 w-6 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-base">Caution: System Configuration</p>
              <p className="mt-1.5 text-amber-700 leading-relaxed">
                Updating these settings affects live calculations on the checkout page, WhatsApp
                widgets, and invoice receipts immediately. Please ensure these values are accurate
                before saving.
              </p>
            </div>
          </div>
        </form>
      )}
    </AdminLayout>
  );
}
