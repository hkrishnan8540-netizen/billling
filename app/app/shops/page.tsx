"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Building, MapPin, Plus, Store } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { EmptyState, ErrorBanner, LoadingState } from "@/components/ui/DataState";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/ToastProvider";

interface BranchItem {
  id: string;
  name: string;
  code: string;
  city: string | null;
  address: string | null;
  phone: string | null;
  isHeadOffice: boolean;
  isActive: boolean;
}

interface ShopItem {
  id: string;
  name: string;
  code: string;
  invoicePrefix: string;
  taxNumber: string | null;
  isActive: boolean;
  sector: { id: string; code: string; name: string };
  branches: BranchItem[];
}

interface SectorOption {
  sectorId: string;
  code: string;
  name: string;
}

export default function ShopsAndBranchesPage() {
  const { notify } = useToast();
  const [shops, setShops] = useState<ShopItem[]>([]);
  const [sectors, setSectors] = useState<SectorOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [shopModalOpen, setShopModalOpen] = useState(false);
  const [branchModalShopId, setBranchModalShopId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [shopForm, setShopForm] = useState({
    name: "",
    code: "",
    sectorId: "",
    invoicePrefix: "INV",
    taxNumber: "",
    phone: "",
    address: "",
  });

  const [branchForm, setBranchForm] = useState({
    name: "",
    code: "",
    city: "",
    state: "",
    phone: "",
    address: "",
    isHeadOffice: false,
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [shopsRes, meRes] = await Promise.all([fetch("/api/tenant/shops"), fetch("/api/auth/me")]);
      const shopsJson = await shopsRes.json();
      const meJson = await meRes.json();
      if (!shopsRes.ok) throw new Error(shopsJson.error ?? "Failed to load shops");
      setShops(shopsJson.shops);
      const secList: SectorOption[] = meJson.user?.enabledSectors ?? [];
      setSectors(secList);
      setShopForm((prev) => ({ ...prev, sectorId: prev.sectorId || secList[0]?.sectorId || "" }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load shops");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const id = setTimeout(() => {
      void load();
    }, 0);
    return () => clearTimeout(id);
  }, [load]);

  async function handleCreateShop(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/tenant/shops", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(shopForm),
      });
      const json = await res.json();
      if (!res.ok) {
        notify(json.error ?? "Failed to create shop", "error");
        return;
      }
      notify(
        json.overageApplied ? "Shop created (usage overage applies)" : "Shop created successfully",
        "success"
      );
      setShopModalOpen(false);
      setShopForm({
        name: "",
        code: "",
        sectorId: sectors[0]?.sectorId ?? "",
        invoicePrefix: "INV",
        taxNumber: "",
        phone: "",
        address: "",
      });
      load();
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateBranch(e: React.FormEvent) {
    e.preventDefault();
    if (!branchModalShopId) return;
    setSaving(true);
    try {
      const res = await fetch("/api/tenant/branches", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...branchForm, shopId: branchModalShopId }),
      });
      const json = await res.json();
      if (!res.ok) {
        notify(json.error ?? "Failed to create branch", "error");
        return;
      }
      notify(
        json.overageApplied ? "Branch created (usage overage applies)" : "Branch created successfully",
        "success"
      );
      setBranchModalShopId(null);
      setBranchForm({ name: "", code: "", city: "", state: "", phone: "", address: "", isHeadOffice: false });
      load();
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <LoadingState label="Loading shops and branches..." />;
  if (error) return <ErrorBanner message={error} onRetry={load} />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Shops &amp; Branches</h1>
          <p className="text-sm text-slate-500">
            Configure your business hierarchy. Creation is governed by your subscription plan limits.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShopModalOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2.5 text-sm font-semibold shadow-xs"
        >
          <Plus className="w-4 h-4" /> Add Shop
        </button>
      </div>

      {shops.length === 0 ? (
        <EmptyState title="No shops configured" description="Create your first shop and branch to start billing." />
      ) : (
        <div className="space-y-5">
          {shops.map((shop) => (
            <div key={shop.id} className="rounded-2xl bg-white border border-slate-200 shadow-xs overflow-hidden">
              <div className="px-6 py-4 bg-slate-50/80 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center">
                    <Store className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-base font-bold text-slate-900">{shop.name}</h2>
                      <span className="text-xs font-mono px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-600">
                        {shop.code}
                      </span>
                      <Badge tone="indigo">{shop.sector.name}</Badge>
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      Invoice Prefix: <strong className="font-mono">{shop.invoicePrefix}</strong>
                      {shop.taxNumber && ` • Tax ID: ${shop.taxNumber}`}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setBranchModalShopId(shop.id)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Branch
                </button>
              </div>

              <div className="p-5 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {shop.branches.map((br) => (
                  <div key={br.id} className="rounded-xl border border-slate-200 p-4 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                          <Building className="w-4 h-4 text-slate-400" />
                          {br.name}
                        </div>
                        {br.isHeadOffice && <Badge tone="emerald">HQ</Badge>}
                      </div>
                      <div className="text-xs font-mono text-slate-500 mt-0.5">{br.code}</div>
                      {(br.city || br.address) && (
                        <div className="flex items-start gap-1.5 text-xs text-slate-500 mt-2">
                          <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          <span>{[br.address, br.city].filter(Boolean).join(", ")}</span>
                        </div>
                      )}
                    </div>
                    <div className="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
                      <span className="text-slate-500">{br.phone ?? "No phone"}</span>
                      <Badge tone={br.isActive ? "emerald" : "rose"}>
                        {br.isActive ? "Active" : "Inactive"}
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create Shop Modal */}
      <Modal open={shopModalOpen} onClose={() => setShopModalOpen(false)} title="Create New Shop">
        <form onSubmit={handleCreateShop} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Shop Name</label>
              <input
                required
                value={shopForm.name}
                onChange={(e) => setShopForm({ ...shopForm, name: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Shop Code</label>
              <input
                required
                value={shopForm.code}
                onChange={(e) => setShopForm({ ...shopForm, code: e.target.value.toUpperCase() })}
                placeholder="SHOP-02"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Business Sector</label>
              <select
                value={shopForm.sectorId}
                onChange={(e) => setShopForm({ ...shopForm, sectorId: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                {sectors.map((s) => (
                  <option key={s.sectorId} value={s.sectorId}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Invoice Prefix</label>
              <input
                required
                value={shopForm.invoicePrefix}
                onChange={(e) => setShopForm({ ...shopForm, invoicePrefix: e.target.value.toUpperCase() })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Tax Number</label>
              <input
                value={shopForm.taxNumber}
                onChange={(e) => setShopForm({ ...shopForm, taxNumber: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Phone</label>
              <input
                value={shopForm.phone}
                onChange={(e) => setShopForm({ ...shopForm, phone: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setShopModalOpen(false)}
              className="px-4 py-2 rounded-xl border border-slate-300 text-sm font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700"
            >
              {saving ? "Creating..." : "Create Shop"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Create Branch Modal */}
      <Modal open={!!branchModalShopId} onClose={() => setBranchModalShopId(null)} title="Add New Branch">
        <form onSubmit={handleCreateBranch} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Branch Name</label>
              <input
                required
                value={branchForm.name}
                onChange={(e) => setBranchForm({ ...branchForm, name: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Branch Code</label>
              <input
                required
                value={branchForm.code}
                onChange={(e) => setBranchForm({ ...branchForm, code: e.target.value.toUpperCase() })}
                placeholder="BLR-NORTH"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">City</label>
              <input
                value={branchForm.city}
                onChange={(e) => setBranchForm({ ...branchForm, city: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Phone</label>
              <input
                value={branchForm.phone}
                onChange={(e) => setBranchForm({ ...branchForm, phone: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Address</label>
              <input
                value={branchForm.address}
                onChange={(e) => setBranchForm({ ...branchForm, address: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs font-medium">
            <input
              type="checkbox"
              checked={branchForm.isHeadOffice}
              onChange={(e) => setBranchForm({ ...branchForm, isHeadOffice: e.target.checked })}
            />
            Mark as Head Office branch
          </label>
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setBranchModalShopId(null)}
              className="px-4 py-2 rounded-xl border border-slate-300 text-sm font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700"
            >
              {saving ? "Creating..." : "Create Branch"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
