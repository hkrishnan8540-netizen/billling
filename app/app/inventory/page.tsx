"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AlertTriangle, ArrowUpDown, Boxes } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { EmptyState, ErrorBanner, LoadingState } from "@/components/ui/DataState";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/ToastProvider";

interface InventoryRow {
  id: string;
  branchId: string;
  productId: string;
  quantity: string;
  batchNumber: string | null;
  expiryDate: string | null;
  rackLocation: string | null;
  branch: { id: string; name: string; code: string };
  product: { id: string; name: string; sku: string; unit: string; lowStockThreshold: number };
}

interface MovementRow {
  id: string;
  type: string;
  quantityDelta: string;
  balanceAfter: string;
  notes: string | null;
  createdAt: string;
  branch: { name: string; code: string };
  product: { name: string; sku: string; unit: string };
  user: { fullName: string } | null;
}

export default function InventoryPage() {
  const { notify } = useToast();
  const [items, setItems] = useState<InventoryRow[]>([]);
  const [movements, setMovements] = useState<MovementRow[]>([]);
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [adjustItem, setAdjustItem] = useState<InventoryRow | null>(null);
  const [adjustType, setAdjustType] = useState<"IN" | "OUT" | "ADJUSTMENT">("IN");
  const [adjustQty, setAdjustQty] = useState(10);
  const [adjustNotes, setAdjustNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/tenant/inventory?lowStockOnly=${lowStockOnly}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Failed to load inventory");
      setItems(json.items);
      setMovements(json.movements);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load inventory");
    } finally {
      setLoading(false);
    }
  }, [lowStockOnly]);

  useEffect(() => {
    const id = setTimeout(() => {
      void load();
    }, 0);
    return () => clearTimeout(id);
  }, [load]);

  async function handleAdjust(e: React.FormEvent) {
    e.preventDefault();
    if (!adjustItem) return;
    setSaving(true);
    try {
      const res = await fetch("/api/tenant/inventory", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          branchId: adjustItem.branchId,
          productId: adjustItem.productId,
          type: adjustType,
          quantity: adjustQty,
          notes: adjustNotes || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        notify(json.error ?? "Stock adjustment failed", "error");
        return;
      }
      notify("Inventory updated", "success");
      setAdjustItem(null);
      setAdjustNotes("");
      load();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Branch Inventory &amp; Stock Ledger</h1>
          <p className="text-sm text-slate-500">
            Track real-time stock quantities per branch, low-stock thresholds, batches, and movements.
          </p>
        </div>
        <label className="inline-flex items-center gap-2 rounded-xl bg-white border border-slate-200 px-3.5 py-2 text-sm font-medium text-slate-700">
          <input
            type="checkbox"
            checked={lowStockOnly}
            onChange={(e) => setLowStockOnly(e.target.checked)}
          />
          Low Stock Only
        </label>
      </div>

      {loading ? (
        <LoadingState label="Loading branch inventory..." />
      ) : error ? (
        <ErrorBanner message={error} onRetry={load} />
      ) : items.length === 0 ? (
        <EmptyState title="No inventory records" description="Add products or adjust filters." />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 rounded-2xl bg-white border border-slate-200 shadow-xs overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 font-semibold text-sm text-slate-900 flex items-center gap-2">
              <Boxes className="w-4 h-4 text-indigo-600" /> Stock Levels
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 uppercase text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-3">Product</th>
                    <th className="px-4 py-3">Branch</th>
                    <th className="px-4 py-3">Batch / Expiry</th>
                    <th className="px-4 py-3">On Hand</th>
                    <th className="px-4 py-3 text-right">Adjust</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map((it) => {
                    const qty = Number(it.quantity);
                    const isLow = qty <= it.product.lowStockThreshold;
                    return (
                      <tr key={it.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-900">{it.product.name}</div>
                          <div className="font-mono text-slate-400">{it.product.sku}</div>
                        </td>
                        <td className="px-4 py-3 text-slate-700">{it.branch.name}</td>
                        <td className="px-4 py-3 text-slate-500">
                          {it.batchNumber ? `Batch ${it.batchNumber}` : "-"}
                          {it.expiryDate && (
                            <div className="text-[11px]">
                              Exp {new Date(it.expiryDate).toLocaleDateString()}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <span className={`font-bold ${isLow ? "text-rose-600" : "text-slate-900"}`}>
                            {qty} {it.product.unit}
                          </span>
                          {isLow && (
                            <div className="inline-flex items-center gap-1 text-[11px] text-amber-600 ml-2">
                              <AlertTriangle className="w-3 h-3" /> Low
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setAdjustItem(it);
                              setAdjustType("IN");
                              setAdjustQty(10);
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                          >
                            <ArrowUpDown className="w-3 h-3" /> Adjust
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="lg:col-span-4 rounded-2xl bg-white border border-slate-200 shadow-xs overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 font-semibold text-sm text-slate-900">
              Recent Stock Movements
            </div>
            <div className="divide-y divide-slate-100 max-h-[540px] overflow-y-auto">
              {movements.map((m) => (
                <div key={m.id} className="px-4 py-3 text-xs">
                  <div className="flex items-center justify-between">
                    <Badge tone={Number(m.quantityDelta) >= 0 ? "emerald" : "amber"}>{m.type}</Badge>
                    <span className="font-mono font-semibold text-slate-900">
                      {Number(m.quantityDelta) >= 0 ? `+${m.quantityDelta}` : m.quantityDelta} (Bal:{" "}
                      {m.balanceAfter})
                    </span>
                  </div>
                  <div className="font-medium text-slate-800 mt-1">{m.product.name}</div>
                  <div className="text-slate-400">
                    {m.branch.code} • {m.user?.fullName ?? "System"} •{" "}
                    {new Date(m.createdAt).toLocaleDateString()}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <Modal
        open={!!adjustItem}
        onClose={() => setAdjustItem(null)}
        title={adjustItem ? `Adjust Stock: ${adjustItem.product.name}` : ""}
        subtitle={adjustItem?.branch.name}
        maxWidth="md"
      >
        <form onSubmit={handleAdjust} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Movement Type</label>
            <select
              value={adjustType}
              onChange={(e) => setAdjustType(e.target.value as "IN" | "OUT" | "ADJUSTMENT")}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option value="IN">Stock In (+ Add)</option>
              <option value="OUT">Stock Out (- Deduct)</option>
              <option value="ADJUSTMENT">Exact Count Override</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Quantity</label>
            <input
              type="number"
              step="0.01"
              min="0.01"
              required
              value={adjustQty}
              onChange={(e) => setAdjustQty(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Notes</label>
            <input
              value={adjustNotes}
              onChange={(e) => setAdjustNotes(e.target.value)}
              placeholder="Reason for adjustment"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setAdjustItem(null)}
              className="px-4 py-2 rounded-xl border border-slate-300 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold"
            >
              {saving ? "Updating..." : "Apply Stock Change"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
