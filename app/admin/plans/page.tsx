"use client";

import React, { useCallback, useEffect, useState } from "react";
import { CheckCircle2, CreditCard, Edit3, Gauge, Plus, Users } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { ErrorBanner, LoadingState } from "@/components/ui/DataState";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/ToastProvider";
import { ADVANCED_FEATURES_CATALOG, formatCurrency } from "@/lib/constants";

interface PlanItem {
  id: string;
  code: string;
  name: string;
  description: string | null;
  isActive: boolean;
  isPublic: boolean;
  monthlyPrice: string;
  quarterlyPrice: string;
  halfYearlyPrice: string;
  yearlyPrice: string;
  durationDays: number;
  maxInvoicesPerMonth: number;
  maxProducts: number;
  maxStorageMb: number;
  advancedFeatures: string[];
  allowOverage: boolean;
  overageInvoicePrice: string;
  overageProductPrice: string;
  overageStorageMbPrice: string;
  _count: { subscriptions: number };
}

const EMPTY_FORM = {
  code: "",
  name: "",
  description: "",
  isActive: true,
  isPublic: true,
  monthlyPrice: 2499,
  quarterlyPrice: 6999,
  halfYearlyPrice: 13499,
  yearlyPrice: 24990,
  durationDays: 30,
  maxInvoicesPerMonth: 1500,
  maxProducts: 1000,
  maxStorageMb: 1024,
  advancedFeatures: ["CREDIT_LEDGER"] as string[],
  allowOverage: true,
  overageInvoicePrice: 1,
  overageProductPrice: 0.5,
  overageStorageMbPrice: 0.25,
};

export default function AdminPlansPage() {
  const { notify } = useToast();
  const [plans, setPlans] = useState<PlanItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<PlanItem | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/plans");
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Failed to load plans");
      setPlans(json.plans);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load plans");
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

  function openCreate() {
    setEditingPlan(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  }

  function openEdit(p: PlanItem) {
    setEditingPlan(p);
    setForm({
      code: p.code,
      name: p.name,
      description: p.description ?? "",
      isActive: p.isActive,
      isPublic: p.isPublic,
      monthlyPrice: Number(p.monthlyPrice),
      quarterlyPrice: Number(p.quarterlyPrice ?? Number(p.monthlyPrice) * 2.8),
      halfYearlyPrice: Number(p.halfYearlyPrice ?? Number(p.monthlyPrice) * 5.4),
      yearlyPrice: Number(p.yearlyPrice),
      durationDays: p.durationDays ?? 30,
      maxInvoicesPerMonth: p.maxInvoicesPerMonth,
      maxProducts: p.maxProducts,
      maxStorageMb: p.maxStorageMb,
      advancedFeatures: p.advancedFeatures,
      allowOverage: p.allowOverage,
      overageInvoicePrice: Number(p.overageInvoicePrice),
      overageProductPrice: Number(p.overageProductPrice),
      overageStorageMbPrice: Number(p.overageStorageMbPrice),
    });
    setModalOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const url = editingPlan ? `/api/admin/plans/${editingPlan.id}` : "/api/admin/plans";
      const method = editingPlan ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const json = await res.json();
      if (!res.ok) {
        notify(json.error ?? "Failed to save plan", "error");
        return;
      }
      notify(editingPlan ? "Plan updated" : "Plan created", "success");
      setModalOpen(false);
      load();
    } finally {
      setSaving(false);
    }
  }

  function toggleFeature(code: string) {
    setForm((prev) => ({
      ...prev,
      advancedFeatures: prev.advancedFeatures.includes(code)
        ? prev.advancedFeatures.filter((f) => f !== code)
        : [...prev.advancedFeatures, code],
    }));
  }

  if (loading) return <LoadingState label="Loading subscription plans..." />;
  if (error) return <ErrorBanner message={error} onRetry={load} />;

  const totalSubscribers = plans.reduce((s, p) => s + p._count.subscriptions, 0);
  const meteredPlans = plans.filter((p) => p.allowOverage).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Usage-Based Subscription Plans ({plans.length})
          </h1>
          <p className="text-sm text-slate-500">
            Configure the 4 usage-metered billing tiers, included quotas, and per-unit overage charges.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white px-4 py-2.5 text-sm font-semibold shadow-xs transition-colors"
        >
          <Plus className="w-4 h-4" /> New Plan
        </button>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="billing-kpi flex items-center justify-between">
          <div>
            <div className="text-xs font-medium text-slate-500">Active Plan Tiers</div>
            <div className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">{plans.length} Plans</div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
            <CreditCard className="w-5 h-5" />
          </div>
        </div>
        <div className="billing-kpi flex items-center justify-between">
          <div>
            <div className="text-xs font-medium text-slate-500">Metered Overage Enabled</div>
            <div className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">
              {meteredPlans} / {plans.length} Tiers
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <Gauge className="w-5 h-5" />
          </div>
        </div>
        <div className="billing-kpi flex items-center justify-between">
          <div>
            <div className="text-xs font-medium text-slate-500">Assigned Organizations</div>
            <div className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">{totalSubscribers}</div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
            <Users className="w-5 h-5" />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {plans.map((p) => (
          <div key={p.id} className="billing-card p-6 flex flex-col justify-between gap-4">
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg font-bold text-slate-900">{p.name}</h2>
                    <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                      {p.code}
                    </span>
                    <Badge tone={p.isActive ? "emerald" : "rose"}>{p.isActive ? "ACTIVE" : "INACTIVE"}</Badge>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">{p.description}</p>
                </div>
                <button
                  type="button"
                  onClick={() => openEdit(p)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
                >
                  <Edit3 className="w-3.5 h-3.5" /> Edit
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 bg-slate-50/90 border border-slate-200/70 rounded-xl p-3.5 text-xs tabular-nums">
                <div>
                  <div className="text-slate-500 text-[11px]">Monthly</div>
                  <div className="text-sm font-bold text-slate-900">{formatCurrency(p.monthlyPrice)}</div>
                </div>
                <div>
                  <div className="text-slate-500 text-[11px]">Quarterly</div>
                  <div className="text-sm font-bold text-slate-900">{formatCurrency(p.quarterlyPrice)}</div>
                </div>
                <div>
                  <div className="text-slate-500 text-[11px]">Half-Yearly</div>
                  <div className="text-sm font-bold text-slate-900">{formatCurrency(p.halfYearlyPrice)}</div>
                </div>
                <div>
                  <div className="text-slate-500 text-[11px]">Yearly</div>
                  <div className="text-sm font-bold text-slate-900">{formatCurrency(p.yearlyPrice)}</div>
                </div>
                <div>
                  <div className="text-slate-500 text-[11px]">Subscribers</div>
                  <div className="text-sm font-bold text-blue-700">
                    {p._count.subscriptions} ({p.durationDays}d)
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5 text-xs tabular-nums">
                <div className="p-2.5 rounded-xl border border-slate-200/80 bg-white">
                  <div className="text-[11px] text-slate-500">Invoices/mo</div>
                  <div className="font-bold text-slate-900 mt-0.5">
                    {p.maxInvoicesPerMonth < 0 ? "Unlimited" : p.maxInvoicesPerMonth.toLocaleString()}
                  </div>
                </div>
                <div className="p-2.5 rounded-xl border border-slate-200/80 bg-white">
                  <div className="text-[11px] text-slate-500">Products</div>
                  <div className="font-bold text-slate-900 mt-0.5">
                    {p.maxProducts < 0 ? "Unlimited" : p.maxProducts.toLocaleString()}
                  </div>
                </div>
                <div className="p-2.5 rounded-xl border border-slate-200/80 bg-white">
                  <div className="text-[11px] text-slate-500">Storage</div>
                  <div className="font-bold text-slate-900 mt-0.5">
                    {p.maxStorageMb < 0 ? "Unlimited" : `${p.maxStorageMb} MB`}
                  </div>
                </div>
              </div>

              <div className="rounded-xl bg-slate-50 border border-slate-200/70 px-3.5 py-2.5 text-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5">
                <span className="font-semibold text-slate-700">
                  Usage Overage:{" "}
                  <span className={p.allowOverage ? "text-emerald-700" : "text-slate-500"}>
                    {p.allowOverage ? "Pay-As-You-Grow Enabled" : "Hard Cap Enforced"}
                  </span>
                </span>
                {p.allowOverage && (
                  <span className="text-slate-600 font-mono text-[11px] tabular-nums">
                    +{formatCurrency(p.overageInvoicePrice)}/inv • +{formatCurrency(p.overageProductPrice)}/sku • +
                    {formatCurrency(p.overageStorageMbPrice)}/MB
                  </span>
                )}
              </div>
            </div>

            {p.advancedFeatures.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-100">
                {p.advancedFeatures.map((f) => (
                  <span
                    key={f}
                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-100 text-[11px] font-medium"
                  >
                    <CheckCircle2 className="w-3 h-3" /> {f.replace(/_/g, " ")}
                  </span>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingPlan ? `Edit Plan: ${editingPlan.name}` : "Create Subscription Plan"}
        maxWidth="2xl"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Plan Code</label>
              <input
                required
                disabled={!!editingPlan}
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                placeholder="SCALE"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono disabled:bg-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Plan Name</label>
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Description</label>
              <input
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Monthly Price (30d)</label>
              <input
                type="number"
                step="0.01"
                required
                value={form.monthlyPrice}
                onChange={(e) => setForm({ ...form, monthlyPrice: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Quarterly Price (90d)</label>
              <input
                type="number"
                step="0.01"
                required
                value={form.quarterlyPrice}
                onChange={(e) => setForm({ ...form, quarterlyPrice: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Half-Yearly Price (180d)</label>
              <input
                type="number"
                step="0.01"
                required
                value={form.halfYearlyPrice}
                onChange={(e) => setForm({ ...form, halfYearlyPrice: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Yearly Price (365d)</label>
              <input
                type="number"
                step="0.01"
                required
                value={form.yearlyPrice}
                onChange={(e) => setForm({ ...form, yearlyPrice: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Base Duration (Days)</label>
              <input
                type="number"
                min={1}
                required
                value={form.durationDays}
                onChange={(e) => setForm({ ...form, durationDays: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="border-t border-slate-200 pt-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
              Included Usage Quotas (-1 = Unlimited)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[
                { key: "maxInvoicesPerMonth", label: "Max Invoices/mo" },
                { key: "maxProducts", label: "Max Products" },
                { key: "maxStorageMb", label: "Storage (MB)" },
              ].map((f) => (
                <div key={f.key}>
                  <label className="block text-xs text-slate-600 mb-1">{f.label}</label>
                  <input
                    type="number"
                    required
                    value={form[f.key as keyof typeof form] as number}
                    onChange={(e) => setForm({ ...form, [f.key]: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="border-t border-slate-200 pt-3">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Overage Pricing (Per Excess Unit)
              </h3>
              <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={form.allowOverage}
                  onChange={(e) => setForm({ ...form, allowOverage: e.target.checked })}
                />
                Allow usage beyond limit with overage charge
              </label>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[
                { key: "overageInvoicePrice", label: "Extra Invoice" },
                { key: "overageProductPrice", label: "Extra Product" },
                { key: "overageStorageMbPrice", label: "Extra MB" },
              ].map((f) => (
                <div key={f.key}>
                  <label className="block text-xs text-slate-600 mb-1">{f.label}</label>
                  <input
                    type="number"
                    step="0.01"
                    value={form[f.key as keyof typeof form] as number}
                    onChange={(e) => setForm({ ...form, [f.key]: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="border-t border-slate-200 pt-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
              Advanced Features
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {ADVANCED_FEATURES_CATALOG.map((feat) => (
                <label
                  key={feat.code}
                  className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs"
                >
                  <input
                    type="checkbox"
                    checked={form.advancedFeatures.includes(feat.code)}
                    onChange={() => toggleFeature(feat.code)}
                  />
                  <span>{feat.label}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-4 pt-2">
            <label className="flex items-center gap-2 text-xs font-medium">
              <input
                type="checkbox"
                checked={form.isActive}
                onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
              />
              Plan Active
            </label>
            <label className="flex items-center gap-2 text-xs font-medium">
              <input
                type="checkbox"
                checked={form.isPublic}
                onChange={(e) => setForm({ ...form, isPublic: e.target.checked })}
              />
              Show on Public Pricing
            </label>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-xl border border-slate-300 text-sm font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700"
            >
              {saving ? "Saving..." : "Save Plan"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
