"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Package, Plus, Search } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { EmptyState, ErrorBanner, LoadingState } from "@/components/ui/DataState";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/ToastProvider";
import { formatCurrency } from "@/lib/constants";

interface ProductRow {
  id: string;
  name: string;
  sku: string;
  category: string;
  unit: string;
  size: string | null;
  color: string | null;
  variant: string | null;
  sectorCode: string;
  costPrice: string;
  sellingPrice: string;
  wholesalePrice: string | null;
  taxRate: string;
  trackBatchExpiry: boolean;
  batchNumber: string | null;
  expiryDate: string | null;
  requiresPrescription: boolean;
  trackSerial: boolean;
  warrantyMonths: number | null;
  isActive: boolean;
  inventoryItems: Array<{ branch: { id: string; name: string; code: string }; quantity: string }>;
}

interface BranchOption {
  id: string;
  name: string;
  code: string;
}

export default function ProductsPage() {
  const { notify } = useToast();
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [branches, setBranches] = useState<BranchOption[]>([]);
  const [sectors, setSectors] = useState<Array<{ code: string; name: string }>>([]);
  const [currency, setCurrency] = useState("INR");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    name: "",
    sku: "",
    sectorCode: "RETAIL",
    category: "General",
    unit: "PCS",
    size: "",
    color: "",
    variant: "",
    costPrice: 0,
    sellingPrice: 0,
    wholesalePrice: "",
    minWholesaleQty: "",
    taxRate: 18,
    lowStockThreshold: 10,
    trackBatchExpiry: false,
    batchNumber: "",
    expiryDate: "",
    requiresPrescription: false,
    trackSerial: false,
    warrantyMonths: "",
    initialBranchId: "",
    initialStockQty: 25,
  });

  const loadBootstrap = useCallback(async () => {
    const [meRes, brRes] = await Promise.all([fetch("/api/auth/me"), fetch("/api/tenant/branches")]);
    const meJson = await meRes.json();
    const brJson = await brRes.json();
    if (meRes.ok && meJson.user) {
      setCurrency(meJson.user.currency || "INR");
      const secs = meJson.user.enabledSectors ?? [];
      setSectors(secs);
      setForm((prev) => ({ ...prev, sectorCode: secs[0]?.code ?? "RETAIL" }));
    }
    if (brRes.ok) {
      const brs = brJson.branches ?? [];
      setBranches(brs);
      setForm((prev) => ({ ...prev, initialBranchId: brs[0]?.id ?? "" }));
    }
  }, []);

  const loadProducts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        pageSize: "15",
        ...(search ? { search } : {}),
      });
      const res = await fetch(`/api/tenant/products?${qs}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Failed to load products");
      setProducts(json.products);
      setTotalPages(json.pagination.totalPages);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load products");
    } finally {
      setLoading(false);
    }
  }, [page, search]);

  useEffect(() => {
    const id = setTimeout(() => {
      void loadBootstrap();
    }, 0);
    return () => clearTimeout(id);
  }, [loadBootstrap]);

  useEffect(() => {
    const id = setTimeout(() => {
      void loadProducts();
    }, 0);
    return () => clearTimeout(id);
  }, [loadProducts]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/tenant/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          size: form.size || null,
          color: form.color || null,
          variant: form.variant || null,
          wholesalePrice: form.wholesalePrice ? Number(form.wholesalePrice) : null,
          minWholesaleQty: form.minWholesaleQty ? Number(form.minWholesaleQty) : null,
          warrantyMonths: form.warrantyMonths ? Number(form.warrantyMonths) : null,
          batchNumber: form.batchNumber || null,
          expiryDate: form.expiryDate || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        notify(json.error ?? "Failed to create product", "error");
        return;
      }
      notify("Product added to catalog", "success");
      setModalOpen(false);
      loadProducts();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Products &amp; Services Catalog</h1>
          <p className="text-sm text-slate-500">
            Manage SKUs, pricing, GST/tax rates, and sector-specific tracking attributes.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2.5 text-sm font-semibold shadow-xs"
        >
          <Plus className="w-4 h-4" /> Add Product
        </button>
      </div>

      <div className="rounded-2xl bg-white border border-slate-200 p-4">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search product name, SKU, or barcode..."
            className="w-full rounded-xl border border-slate-200 pl-9 pr-3 py-2 text-sm"
          />
        </div>
      </div>

      {loading ? (
        <LoadingState label="Loading products..." />
      ) : error ? (
        <ErrorBanner message={error} onRetry={loadProducts} />
      ) : products.length === 0 ? (
        <EmptyState title="No products found" description="Create your first product or service item." />
      ) : (
        <div className="rounded-2xl bg-white border border-slate-200 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 font-semibold">Product</th>
                  <th className="px-4 py-3 font-semibold">Sector &amp; Category</th>
                  <th className="px-4 py-3 font-semibold">Cost / Selling</th>
                  <th className="px-4 py-3 font-semibold">Sector Flags</th>
                  <th className="px-4 py-3 font-semibold">Branch Stock</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {products.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900 flex items-center gap-2">
                        <Package className="w-4 h-4 text-slate-400" />
                        {p.name}
                      </div>
                      <div className="text-xs font-mono text-slate-500">
                        {p.sku} • {p.unit} • Tax {p.taxRate}%
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <Badge tone="indigo">{p.sectorCode}</Badge>
                      <div className="text-slate-500 mt-1">{p.category}</div>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <div className="font-semibold text-slate-900">
                        {formatCurrency(p.sellingPrice, currency)}
                      </div>
                      <div className="text-slate-500">Cost: {formatCurrency(p.costPrice, currency)}</div>
                      {p.wholesalePrice && (
                        <div className="text-indigo-600">
                          B2B: {formatCurrency(p.wholesalePrice, currency)}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs space-y-1">
                      {p.trackBatchExpiry && (
                        <div className="text-emerald-700">
                          Batch: {p.batchNumber ?? "-"}{" "}
                          {p.expiryDate ? `(Exp ${new Date(p.expiryDate).toLocaleDateString()})` : ""}
                        </div>
                      )}
                      {p.requiresPrescription && <Badge tone="amber">Rx Required</Badge>}
                      {p.trackSerial && (
                        <div className="text-sky-700">
                          Serial Tracked ({p.warrantyMonths ?? 0}m warranty)
                        </div>
                      )}
                      {(p.size || p.color || p.variant) && (
                        <div className="text-indigo-700">
                          {[p.size && `Size ${p.size}`, p.color, p.variant].filter(Boolean).join(" • ")}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {p.inventoryItems.map((inv) => (
                        <div key={inv.branch.id} className="text-slate-700">
                          {inv.branch.code}: <strong>{Number(inv.quantity)}</strong>
                        </div>
                      ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="px-4 py-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500">
            <span>
              Page {page} of {totalPages}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="p-1.5 rounded-lg border border-slate-200 disabled:opacity-40"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="p-1.5 rounded-lg border border-slate-200 disabled:opacity-40"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Add Product / Service" maxWidth="2xl">
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Name</label>
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">SKU</label>
              <input
                required
                value={form.sku}
                onChange={(e) => setForm({ ...form, sku: e.target.value.toUpperCase() })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Sector</label>
              <select
                value={form.sectorCode}
                onChange={(e) => setForm({ ...form, sectorCode: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                {sectors.map((s) => (
                  <option key={s.code} value={s.code}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Category</label>
              <input
                required
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Cost Price</label>
              <input
                type="number"
                step="0.01"
                required
                value={form.costPrice}
                onChange={(e) => setForm({ ...form, costPrice: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Selling Price</label>
              <input
                type="number"
                step="0.01"
                required
                value={form.sellingPrice}
                onChange={(e) => setForm({ ...form, sellingPrice: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Unit</label>
              <input
                required
                value={form.unit}
                onChange={(e) => setForm({ ...form, unit: e.target.value.toUpperCase() })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Tax Rate (%)</label>
              <input
                type="number"
                step="0.01"
                required
                value={form.taxRate}
                onChange={(e) => setForm({ ...form, taxRate: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Initial Stock Branch</label>
              <select
                value={form.initialBranchId}
                onChange={(e) => setForm({ ...form, initialBranchId: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Opening Quantity</label>
              <input
                type="number"
                min={0}
                value={form.initialStockQty}
                onChange={(e) => setForm({ ...form, initialStockQty: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Size (Textile/Variant)</label>
              <input
                value={form.size}
                onChange={(e) => setForm({ ...form, size: e.target.value })}
                placeholder="S / M / L / XL / Free Size"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Color / Variant</label>
              <input
                value={form.color}
                onChange={(e) => setForm({ ...form, color: e.target.value })}
                placeholder="Indigo Blue / Silk"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="border-t border-slate-200 pt-3 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={form.trackBatchExpiry}
                onChange={(e) => setForm({ ...form, trackBatchExpiry: e.target.checked })}
              />
              Track Batch &amp; Expiry
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={form.requiresPrescription}
                onChange={(e) => setForm({ ...form, requiresPrescription: e.target.checked })}
              />
              Requires Prescription (Rx)
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={form.trackSerial}
                onChange={(e) => setForm({ ...form, trackSerial: e.target.checked })}
              />
              Track Serial / Warranty
            </label>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-xl border border-slate-300 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700"
            >
              {saving ? "Saving..." : "Save Product"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
