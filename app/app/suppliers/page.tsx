"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Plus, Truck } from "lucide-react";
import { Badge, statusTone } from "@/components/ui/Badge";
import { EmptyState, ErrorBanner, LoadingState } from "@/components/ui/DataState";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/ToastProvider";
import { formatCurrency } from "@/lib/constants";

interface SupplierRow {
  id: string;
  name: string;
  contactPerson: string | null;
  email: string | null;
  phone: string | null;
  paymentTerms: string | null;
  _count: { purchaseOrders: number };
}

interface PORow {
  id: string;
  poNumber: string;
  status: string;
  totalAmount: string;
  createdAt: string;
  branch: { name: string; code: string };
  supplier: { name: string };
}

interface BranchOption {
  id: string;
  name: string;
}

interface ProductOption {
  id: string;
  name: string;
  sku: string;
  costPrice: string;
}

export default function SuppliersPage() {
  const { notify } = useToast();
  const [suppliers, setSuppliers] = useState<SupplierRow[]>([]);
  const [pos, setPos] = useState<PORow[]>([]);
  const [branches, setBranches] = useState<BranchOption[]>([]);
  const [products, setProducts] = useState<ProductOption[]>([]);
  const [currency, setCurrency] = useState("INR");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [supModal, setSupModal] = useState(false);
  const [poModal, setPoModal] = useState(false);
  const [saving, setSaving] = useState(false);

  const [supForm, setSupForm] = useState({
    name: "",
    contactPerson: "",
    email: "",
    phone: "",
    paymentTerms: "Net 30",
  });

  const [poForm, setPoForm] = useState({
    branchId: "",
    supplierId: "",
    productId: "",
    quantity: 10,
    unitCost: 100,
    notes: "",
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [supRes, poRes, brRes, prodRes, meRes] = await Promise.all([
        fetch("/api/tenant/suppliers"),
        fetch("/api/tenant/purchase-orders"),
        fetch("/api/tenant/branches"),
        fetch("/api/tenant/products?pageSize=100"),
        fetch("/api/auth/me"),
      ]);
      const supJson = await supRes.json();
      const poJson = await poRes.json();
      const brJson = await brRes.json();
      const prodJson = await prodRes.json();
      const meJson = await meRes.json();

      if (!supRes.ok) throw new Error(supJson.error ?? "Failed to load suppliers");
      const sups: SupplierRow[] = supJson.suppliers ?? [];
      const brs: BranchOption[] = brJson.branches ?? [];
      const prods: ProductOption[] = prodJson.products ?? [];

      setSuppliers(sups);
      setPos(poJson.purchaseOrders ?? []);
      setBranches(brs);
      setProducts(prods);
      if (meRes.ok && meJson.user) setCurrency(meJson.user.currency || "INR");
      setPoForm((prev) => ({
        ...prev,
        branchId: prev.branchId || brs[0]?.id || "",
        supplierId: prev.supplierId || sups[0]?.id || "",
        productId: prev.productId || prods[0]?.id || "",
        unitCost: prev.productId ? prev.unitCost : Number(prods[0]?.costPrice ?? 100),
      }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load suppliers");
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

  async function handleCreateSupplier(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/tenant/suppliers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(supForm),
      });
      const json = await res.json();
      if (!res.ok) {
        notify(json.error ?? "Failed to create supplier", "error");
        return;
      }
      notify("Supplier added", "success");
      setSupModal(false);
      setSupForm({ name: "", contactPerson: "", email: "", phone: "", paymentTerms: "Net 30" });
      load();
    } finally {
      setSaving(false);
    }
  }

  async function handleCreatePO(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/tenant/purchase-orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          branchId: poForm.branchId,
          supplierId: poForm.supplierId,
          status: "RECEIVED",
          notes: poForm.notes || null,
          items: [
            {
              productId: poForm.productId,
              quantity: poForm.quantity,
              unitCost: poForm.unitCost,
            },
          ],
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        notify(json.error ?? "Failed to receive purchase order", "error");
        return;
      }
      notify(`Received ${json.purchaseOrder.poNumber} into branch stock`, "success");
      setPoModal(false);
      load();
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <LoadingState label="Loading suppliers & purchase orders..." />;
  if (error) return <ErrorBanner message={error} onRetry={load} />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Suppliers &amp; Purchase Orders</h1>
          <p className="text-sm text-slate-500">
            Manage vendor directory and receive restock purchase orders directly into branch inventory.
          </p>
        </div>
        <div className="flex gap-2.5">
          <button
            type="button"
            onClick={() => setSupModal(true)}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 px-4 py-2.5 text-sm font-semibold"
          >
            <Plus className="w-4 h-4" /> Add Supplier
          </button>
          <button
            type="button"
            onClick={() => setPoModal(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2.5 text-sm font-semibold shadow-xs"
          >
            <Truck className="w-4 h-4" /> Receive Stock (PO)
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-2xl bg-white border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 font-semibold text-sm text-slate-900">
            Suppliers ({suppliers.length})
          </div>
          {suppliers.length === 0 ? (
            <EmptyState title="No suppliers" description="Add suppliers to track purchasing." />
          ) : (
            <div className="divide-y divide-slate-100">
              {suppliers.map((s) => (
                <div key={s.id} className="px-5 py-3 flex items-center justify-between text-sm">
                  <div>
                    <div className="font-semibold text-slate-900">{s.name}</div>
                    <div className="text-xs text-slate-500">
                      {[s.contactPerson, s.phone, s.email].filter(Boolean).join(" • ")}
                    </div>
                  </div>
                  <div className="text-right text-xs">
                    <div className="font-medium text-slate-700">{s.paymentTerms ?? "Standard"}</div>
                    <div className="text-slate-400">{s._count.purchaseOrders} POs</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 rounded-2xl bg-white border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 font-semibold text-sm text-slate-900">
            Recent Purchase Orders
          </div>
          <div className="divide-y divide-slate-100">
            {pos.map((po) => (
              <div key={po.id} className="px-5 py-3 flex items-center justify-between text-xs">
                <div>
                  <div className="font-mono font-semibold text-slate-900">{po.poNumber}</div>
                  <div className="text-slate-500">
                    {po.supplier.name} → {po.branch.code}
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-semibold text-slate-900">
                    {formatCurrency(po.totalAmount, currency)}
                  </div>
                  <Badge tone={statusTone(po.status)}>{po.status}</Badge>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <Modal open={supModal} onClose={() => setSupModal(false)} title="Add Supplier">
        <form onSubmit={handleCreateSupplier} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Supplier Name</label>
            <input
              required
              value={supForm.name}
              onChange={(e) => setSupForm({ ...supForm, name: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Contact Person</label>
              <input
                value={supForm.contactPerson}
                onChange={(e) => setSupForm({ ...supForm, contactPerson: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Payment Terms</label>
              <input
                value={supForm.paymentTerms}
                onChange={(e) => setSupForm({ ...supForm, paymentTerms: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Phone</label>
              <input
                value={supForm.phone}
                onChange={(e) => setSupForm({ ...supForm, phone: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Email</label>
              <input
                type="email"
                value={supForm.email}
                onChange={(e) => setSupForm({ ...supForm, email: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setSupModal(false)} className="px-4 py-2 rounded-xl border border-slate-300 text-sm">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold">
              {saving ? "Saving..." : "Save Supplier"}
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={poModal} onClose={() => setPoModal(false)} title="Receive Purchase Order">
        <form onSubmit={handleCreatePO} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Destination Branch</label>
              <select
                value={poForm.branchId}
                onChange={(e) => setPoForm({ ...poForm, branchId: e.target.value })}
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
              <label className="block text-xs font-semibold text-slate-700 mb-1">Supplier</label>
              <select
                value={poForm.supplierId}
                onChange={(e) => setPoForm({ ...poForm, supplierId: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Product</label>
            <select
              value={poForm.productId}
              onChange={(e) => {
                const p = products.find((x) => x.id === e.target.value);
                setPoForm({
                  ...poForm,
                  productId: e.target.value,
                  unitCost: p ? Number(p.costPrice) : poForm.unitCost,
                });
              }}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.sku})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Quantity</label>
              <input
                type="number"
                min={1}
                required
                value={poForm.quantity}
                onChange={(e) => setPoForm({ ...poForm, quantity: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Unit Cost</label>
              <input
                type="number"
                step="0.01"
                min={0}
                required
                value={poForm.unitCost}
                onChange={(e) => setPoForm({ ...poForm, unitCost: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setPoModal(false)} className="px-4 py-2 rounded-xl border border-slate-300 text-sm">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold">
              {saving ? "Receiving..." : "Receive & Update Stock"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
