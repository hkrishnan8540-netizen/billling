"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Activity,
  ArrowUpRight,
  Building2,
  CheckCircle2,
  CreditCard,
  Gauge,
  Receipt,
  Save,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { Badge, statusTone } from "@/components/ui/Badge";
import { ErrorBanner, LoadingState } from "@/components/ui/DataState";
import { useToast } from "@/components/ui/ToastProvider";
import { formatCurrency } from "@/lib/constants";
import type { TenantUsageSummary } from "@/lib/subscription";

interface BillingRecord {
  id: string;
  periodStart: string;
  periodEnd: string;
  baseCharge: string;
  overageCharge: string;
  totalAmount: string;
  status: string;
  reference: string | null;
}

interface PlanOption {
  id: string;
  name: string;
  code: string;
  description: string | null;
  monthlyPrice: string;
  quarterlyPrice: string | null;
  halfYearlyPrice: string | null;
  yearlyPrice: string;
  durationDays: number;
  maxInvoicesPerMonth: number;
  maxProducts: number;
  maxStorageMb: number;
  allowOverage: boolean;
  overageInvoicePrice: string;
  overageProductPrice: string;
  overageStorageMbPrice: string;
  advancedFeatures: string[];
}

interface UpgradeRequestRow {
  id: string;
  billingCycle: string;
  approveOverage: boolean;
  status: string;
  createdAt: string;
  notes: string | null;
  requestedPlan: { name: string; code: string };
}

interface UsageEventRow {
  id: string;
  resource: string;
  quantity: number;
  createdAt: string;
  metadataJson: Record<string, unknown> | null;
}

type CycleKey = "MONTHLY" | "QUARTERLY" | "HALF_YEARLY" | "YEARLY";

function getPlanCyclePrice(plan: PlanOption, cycle: CycleKey): number {
  const m = Number(plan.monthlyPrice);
  switch (cycle) {
    case "QUARTERLY":
      return plan.quarterlyPrice != null ? Number(plan.quarterlyPrice) : m * 3;
    case "HALF_YEARLY":
      return plan.halfYearlyPrice != null ? Number(plan.halfYearlyPrice) : m * 6;
    case "YEARLY":
      return Number(plan.yearlyPrice);
    default:
      return m;
  }
}

export default function SubscriptionAndSettingsPage() {
  const { notify } = useToast();
  const [usage, setUsage] = useState<TenantUsageSummary | null>(null);
  const [records, setRecords] = useState<BillingRecord[]>([]);
  const [plans, setPlans] = useState<PlanOption[]>([]);
  const [requests, setRequests] = useState<UpgradeRequestRow[]>([]);
  const [usageEvents, setUsageEvents] = useState<UsageEventRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [togglingOverage, setTogglingOverage] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"USAGE" | "PLANS" | "PROFILE">("USAGE");

  const [selectedCycle, setSelectedCycle] = useState<CycleKey>("MONTHLY");
  const [upgradeNotes, setUpgradeNotes] = useState("");
  const [approveOverageOnSwitch, setApproveOverageOnSwitch] = useState(true);

  const [profile, setProfile] = useState({
    name: "",
    legalName: "",
    taxId: "",
    email: "",
    phone: "",
    address: "",
    currency: "INR",
    printingPreference: "A4_STANDARD",
    receiptFooter: "",
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [usageRes, profRes, upgRes] = await Promise.all([
        fetch("/api/tenant/usage"),
        fetch("/api/tenant/profile"),
        fetch("/api/tenant/upgrade-requests"),
      ]);
      const profJson = await profRes.json();
      if (!profRes.ok) throw new Error(profJson.error ?? "Failed to load profile");
      const t = profJson.tenant;
      setProfile({
        name: t.name ?? "",
        legalName: t.legalName ?? "",
        taxId: t.taxId ?? "",
        email: t.email ?? "",
        phone: t.phone ?? "",
        address: t.address ?? "",
        currency: t.currency ?? "INR",
        printingPreference: t.printingPreference ?? "A4_STANDARD",
        receiptFooter: t.receiptFooter ?? "",
      });
      if (usageRes.ok) {
        const usageJson = await usageRes.json();
        setUsage(usageJson.usage);
        setRecords(usageJson.billingRecords ?? []);
        setUsageEvents(usageJson.usageEvents ?? []);
        if (Array.isArray(usageJson.availablePlans) && usageJson.availablePlans.length > 0) {
          setPlans(usageJson.availablePlans.slice(0, 4));
        }
      }
      if (upgRes.ok) {
        const upgJson = await upgRes.json();
        const avail: PlanOption[] = upgJson.availablePlans ?? [];
        if (avail.length > 0) setPlans(avail.slice(0, 4));
        setRequests(upgJson.requests ?? []);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load subscription & settings");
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

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/tenant/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(profile),
      });
      const json = await res.json();
      if (!res.ok) {
        notify(json.error ?? "Failed to save business profile", "error");
        return;
      }
      notify("Business profile updated", "success");
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleOverage(nextValue: boolean) {
    setTogglingOverage(true);
    try {
      const res = await fetch("/api/tenant/usage", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ approvedOverage: nextValue }),
      });
      const json = await res.json();
      if (!res.ok) {
        notify(json.error ?? "Unable to update overage preference", "error");
        return;
      }
      setUsage(json.usage);
      notify(
        nextValue ? "Pay-as-you-grow overage enabled" : "Pay-as-you-grow overage disabled",
        "success"
      );
    } finally {
      setTogglingOverage(false);
    }
  }

  async function requestPlanSwitch(plan: PlanOption) {
    setSaving(true);
    try {
      const res = await fetch("/api/tenant/upgrade-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          requestedPlanId: plan.id,
          billingCycle: selectedCycle,
          approveOverage: plan.allowOverage ? approveOverageOnSwitch : false,
          notes: upgradeNotes || `Requested switch to ${plan.name} (${selectedCycle})`,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        notify(json.error ?? "Failed to submit plan request", "error");
        return;
      }
      notify(`Request for ${plan.name} (${selectedCycle}) sent to Super Admin`, "success");
      setUpgradeNotes("");
      load();
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <LoadingState label="Loading subscription meters & settings..." />;
  if (error) return <ErrorBanner message={error} onRetry={load} />;

  const currency = profile.currency || "INR";

  return (
    <div className="space-y-6">
      {/* Header + Sub-nav Tabs */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Usage-Based Subscription &amp; Settings
          </h1>
          <p className="text-sm text-slate-500">
            Track real-time invoice, product, and storage consumption across the 4 usage-metered plans.
          </p>
        </div>

        <div className="inline-flex rounded-xl bg-white border border-slate-200 p-1 shadow-xs">
          {(
            [
              { id: "USAGE", label: "Usage & Meters", icon: Gauge },
              { id: "PLANS", label: "4 Usage Plans", icon: Sparkles },
              { id: "PROFILE", label: "Business & Print", icon: Building2 },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-all ${
                  active ? "bg-blue-600 text-white shadow-xs" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Top Billing Hero Card */}
      {usage && (
        <div className="rounded-2xl bg-[#0b1120] text-white p-6 shadow-lg border border-slate-800 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-7 space-y-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-500/20 border border-blue-400/30 text-blue-300 text-xs font-semibold">
                <CreditCard className="w-3.5 h-3.5" /> {usage.planName}
              </span>
              <Badge tone={statusTone(usage.subscriptionStatus)}>{usage.subscriptionStatus}</Badge>
              <span className="text-xs text-slate-400 font-mono">
                {usage.billingCycle} • {usage.durationDays ?? 30}d cycle
                {usage.daysRemaining !== null && ` • ${usage.daysRemaining}d remaining`}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-4 pt-3">
              <div>
                <div className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">Base Fee</div>
                <div className="text-xl font-bold tabular-nums mt-0.5">
                  {formatCurrency(usage.baseAmount, currency)}
                </div>
              </div>
              <div>
                <div className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
                  Metered Overage
                </div>
                <div
                  className={`text-xl font-bold tabular-nums mt-0.5 ${
                    usage.estimatedOverageAmount > 0 ? "text-amber-400" : "text-emerald-400"
                  }`}
                >
                  +{formatCurrency(usage.estimatedOverageAmount, currency)}
                </div>
              </div>
              <div>
                <div className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
                  Est. Cycle Total
                </div>
                <div className="text-xl font-bold text-white tabular-nums mt-0.5">
                  {formatCurrency(usage.estimatedTotalAmount, currency)}
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 rounded-xl bg-slate-900/90 border border-slate-800 p-4 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-semibold text-white">Pay-As-You-Grow Overage Billing</div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  {usage.allowOverage
                    ? "Automatically bill excess invoices, SKUs & storage per unit instead of blocking."
                    : "Current plan enforces a hard quota cap at included allowance."}
                </div>
              </div>
              {usage.allowOverage ? (
                <button
                  type="button"
                  disabled={togglingOverage}
                  onClick={() => handleToggleOverage(!usage.approvedOverage)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors shrink-0 ${
                    usage.approvedOverage
                      ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 hover:bg-emerald-500/30"
                      : "bg-slate-800 text-slate-300 border border-slate-700 hover:bg-slate-700"
                  }`}
                >
                  {usage.approvedOverage ? "Enabled ✓" : "Enable"}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setActiveTab("PLANS")}
                  className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold shrink-0"
                >
                  Upgrade
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 1: USAGE & METERS */}
      {activeTab === "USAGE" && usage && (
        <div className="space-y-6">
          {/* 3 Metered Resource Gauges */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {Object.values(usage.meters)
              .filter((m) => m.resource === "invoices" || m.resource === "products" || m.resource === "storageMb")
              .map((m) => {
                const overQuota = !m.isUnlimited && m.used > m.limit;
                return (
                  <div key={m.resource} className="billing-card p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                        {m.label}
                      </span>
                      <span
                        className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                          overQuota
                            ? "bg-amber-50 text-amber-800 border border-amber-200"
                            : "bg-slate-100 text-slate-700"
                        }`}
                      >
                        {m.isUnlimited ? "Unlimited" : `${m.percentUsed}% used`}
                      </span>
                    </div>

                    <div className="flex items-baseline justify-between">
                      <div className="text-2xl font-bold text-slate-900 tabular-nums">
                        {m.used.toLocaleString()}
                        <span className="text-sm font-normal text-slate-400">
                          {" "}
                          / {m.isUnlimited || m.limit < 0 ? "Unlimited" : m.limit.toLocaleString()}
                        </span>
                      </div>
                      {m.overageCharge > 0 && (
                        <span className="text-xs font-bold text-amber-700 tabular-nums">
                          +{formatCurrency(m.overageCharge, currency)}
                        </span>
                      )}
                    </div>

                    <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          m.isUnlimited || m.limit < 0
                            ? "bg-emerald-500"
                            : overQuota
                              ? "bg-amber-500"
                              : m.percentUsed >= 85
                                ? "bg-rose-500"
                                : "bg-blue-600"
                        }`}
                        style={{ width: `${m.isUnlimited || m.limit < 0 ? 18 : Math.min(100, m.percentUsed)}%` }}
                      />
                    </div>

                    <div className="pt-1 flex items-center justify-between text-[11px] text-slate-500 border-t border-slate-100 tabular-nums">
                      <span>
                        {m.isUnlimited
                          ? "Unlimited allowance"
                          : `Overage rate: ${formatCurrency(m.overageRate, currency)} / unit`}
                      </span>
                      {m.overageCount > 0 && (
                        <span className="font-semibold text-amber-700">+{m.overageCount} excess</span>
                      )}
                    </div>
                  </div>
                );
              })}
          </div>

          {/* Client Organization Capacity */}
          <div className="billing-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Organization Capacity Quotas</h2>
                <p className="text-xs text-slate-500">
                  Configured per client independently of your usage-based billing tier.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab("PLANS")}
                className="text-xs font-semibold text-blue-600 hover:underline inline-flex items-center gap-1"
              >
                Compare 4 Plans <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {Object.values(usage.meters)
                .filter((m) => m.resource === "shops" || m.resource === "branches" || m.resource === "employees")
                .map((m) => (
                  <div
                    key={m.resource}
                    className="rounded-xl bg-slate-50 border border-slate-200/80 px-4 py-3 flex items-center justify-between text-xs"
                  >
                    <span className="text-slate-600 font-semibold">{m.label}</span>
                    <span className="font-bold text-slate-900 tabular-nums">
                      {m.used} / {m.isUnlimited || m.limit < 0 ? "Unlimited" : m.limit}
                    </span>
                  </div>
                ))}
            </div>
          </div>

          {/* Usage Telemetry + Billing Ledger */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 billing-card overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200/80 flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Activity className="w-4 h-4 text-blue-600" /> Recent Usage Events
                </h3>
                <span className="text-[11px] text-slate-400">Idempotent Meter Log</span>
              </div>
              <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
                {usageEvents.length === 0 ? (
                  <div className="p-6 text-xs text-slate-500 text-center">
                    No metered usage events recorded yet this cycle.
                  </div>
                ) : (
                  usageEvents.map((ev) => (
                    <div key={ev.id} className="px-5 py-2.5 flex items-center justify-between text-xs">
                      <div>
                        <div className="font-semibold text-slate-800 capitalize">
                          {ev.resource} (+{ev.quantity})
                        </div>
                        <div className="text-[11px] text-slate-400 font-mono">
                          {String(ev.metadataJson?.invoiceNumber ?? ev.metadataJson?.sku ?? "Metered unit")}
                        </div>
                      </div>
                      <span className="text-[11px] text-slate-400 tabular-nums">
                        {new Date(ev.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="lg:col-span-7 billing-card overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200/80 flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Receipt className="w-4 h-4 text-blue-600" /> Subscription Cycle Invoices
                </h3>
                <span className="text-[11px] text-slate-400">Base + Usage Overage</span>
              </div>
              {records.length === 0 ? (
                <div className="p-6 text-xs text-slate-500 text-center">No subscription billing records yet.</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-500 uppercase border-b border-slate-200">
                      <tr>
                        <th className="px-4 py-2.5 font-semibold">Reference</th>
                        <th className="px-4 py-2.5 font-semibold">Cycle</th>
                        <th className="px-4 py-2.5 font-semibold text-right">Base</th>
                        <th className="px-4 py-2.5 font-semibold text-right">Overage</th>
                        <th className="px-4 py-2.5 font-semibold text-right">Total</th>
                        <th className="px-4 py-2.5 font-semibold">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 tabular-nums">
                      {records.map((r) => (
                        <tr key={r.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-2.5 font-mono font-medium text-slate-800">
                            {r.reference ?? r.id.slice(0, 8)}
                          </td>
                          <td className="px-4 py-2.5 text-slate-600">
                            {new Date(r.periodStart).toLocaleDateString()} –{" "}
                            {new Date(r.periodEnd).toLocaleDateString()}
                          </td>
                          <td className="px-4 py-2.5 text-right">{formatCurrency(r.baseCharge, currency)}</td>
                          <td className="px-4 py-2.5 text-right text-amber-700">
                            {formatCurrency(r.overageCharge, currency)}
                          </td>
                          <td className="px-4 py-2.5 text-right font-bold text-slate-900">
                            {formatCurrency(r.totalAmount, currency)}
                          </td>
                          <td className="px-4 py-2.5">
                            <Badge tone={statusTone(r.status)}>{r.status}</Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: 4 USAGE-BASED PLANS COMPARISON & UPGRADE */}
      {activeTab === "PLANS" && (
        <div className="space-y-5">
          <div className="billing-card p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Choose From 4 Usage-Based Subscription Plans
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Pick a billing duration and request an instant plan switch. Paid tiers include metered pay-as-you-grow overage.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <div className="inline-flex rounded-xl bg-slate-100 p-1 text-xs font-semibold">
                {(
                  [
                    { id: "MONTHLY", label: "Monthly" },
                    { id: "QUARTERLY", label: "Quarterly" },
                    { id: "HALF_YEARLY", label: "Half-Yearly" },
                    { id: "YEARLY", label: "Yearly" },
                  ] as const
                ).map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelectedCycle(c.id)}
                    className={`px-3 py-1.5 rounded-lg transition-all ${
                      selectedCycle === c.id ? "bg-white text-slate-900 shadow-xs" : "text-slate-600"
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
                <input
                  type="checkbox"
                  checked={approveOverageOnSwitch}
                  onChange={(e) => setApproveOverageOnSwitch(e.target.checked)}
                />
                Approve metered overage
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">
            {plans.map((p) => {
              const isCurrent = usage?.planId === p.id;
              const price = getPlanCyclePrice(p, selectedCycle);
              const suffix =
                selectedCycle === "YEARLY"
                  ? "/yr"
                  : selectedCycle === "HALF_YEARLY"
                    ? "/6mo"
                    : selectedCycle === "QUARTERLY"
                      ? "/qtr"
                      : "/mo";
              return (
                <div
                  key={p.id}
                  className={`rounded-2xl bg-white p-5 border flex flex-col justify-between transition-all ${
                    isCurrent
                      ? "border-blue-600 ring-2 ring-blue-600/15 shadow-md"
                      : "border-slate-200/90 shadow-xs hover:border-slate-300"
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                        {p.code}
                      </span>
                      {isCurrent ? (
                        <Badge tone="indigo">Current Plan</Badge>
                      ) : p.allowOverage ? (
                        <Badge tone="emerald">Usage Metered</Badge>
                      ) : (
                        <Badge tone="slate">Hard Cap</Badge>
                      )}
                    </div>
                    <h3 className="text-lg font-bold text-slate-900 mt-3">{p.name}</h3>
                    <p className="text-xs text-slate-500 mt-1 min-h-9">{p.description}</p>

                    <div className="mt-4 pb-3 border-b border-slate-100 flex items-baseline gap-1">
                      <span className="text-2xl font-bold text-slate-900 tabular-nums">
                        {formatCurrency(price, currency)}
                      </span>
                      <span className="text-xs text-slate-500">{suffix}</span>
                    </div>

                    <div className="mt-3 space-y-2 text-xs text-slate-700 tabular-nums">
                      <div className="flex justify-between">
                        <span className="text-slate-500">Invoices / mo</span>
                        <strong>{p.maxInvoicesPerMonth.toLocaleString()}</strong>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Products</span>
                        <strong>{p.maxProducts.toLocaleString()}</strong>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Storage</span>
                        <strong>{p.maxStorageMb} MB</strong>
                      </div>
                    </div>

                    <div className="mt-3 rounded-xl bg-slate-50 border border-slate-200/70 p-2.5 text-[11px] text-slate-600 space-y-1 tabular-nums">
                      {p.allowOverage ? (
                        <>
                          <div className="font-semibold text-slate-800">Metered Overage Rates:</div>
                          <div>+{formatCurrency(p.overageInvoicePrice, currency)} / extra invoice</div>
                          <div>+{formatCurrency(p.overageProductPrice, currency)} / extra SKU</div>
                          <div>+{formatCurrency(p.overageStorageMbPrice, currency)} / extra MB</div>
                        </>
                      ) : (
                        <div>Hard quota limit during 14-day evaluation.</div>
                      )}
                    </div>

                    {p.advancedFeatures.length > 0 && (
                      <div className="mt-3 space-y-1">
                        {p.advancedFeatures.slice(0, 4).map((f) => (
                          <div key={f} className="flex items-center gap-1.5 text-[11px] text-slate-700">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            <span>{f.replace(/_/g, " ")}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => requestPlanSwitch(p)}
                    className={`mt-5 w-full inline-flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-semibold transition-colors ${
                      isCurrent
                        ? "bg-slate-100 text-slate-700 hover:bg-slate-200"
                        : "bg-blue-600 hover:bg-blue-700 text-white shadow-xs"
                    }`}
                  >
                    <ArrowUpRight className="w-3.5 h-3.5" />
                    {isCurrent ? `Renew ${p.name}` : `Switch to ${p.name}`}
                  </button>
                </div>
              );
            })}
          </div>

          <div className="billing-card p-4 space-y-3">
            <div className="flex flex-col sm:flex-row gap-3 items-center">
              <input
                value={upgradeNotes}
                onChange={(e) => setUpgradeNotes(e.target.value)}
                placeholder="Optional note for Super Admin (e.g., PO reference, custom volume request)..."
                className="flex-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-xs"
              />
            </div>
            {requests.length > 0 && (
              <div className="pt-2 border-t border-slate-100 space-y-1.5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Recent Plan Change Requests
                </div>
                {requests.slice(0, 4).map((r) => (
                  <div key={r.id} className="flex items-center justify-between text-xs py-1">
                    <span className="text-slate-700">
                      Requested <strong>{r.requestedPlan.name}</strong> ({r.billingCycle})
                      {r.approveOverage ? " • Overage Approved" : ""}
                    </span>
                    <Badge tone={statusTone(r.status)}>{r.status}</Badge>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: BUSINESS PROFILE & INVOICE PRINTING */}
      {activeTab === "PROFILE" && (
        <form onSubmit={saveProfile} className="billing-card p-6 space-y-5">
          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Organization Profile &amp; Invoice Printing Preferences
              </h2>
              <p className="text-xs text-slate-500">
                Appears on A4 GST tax invoices and 80mm thermal POS receipts.
              </p>
            </div>
            <ShieldCheck className="w-5 h-5 text-blue-600" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Business Name</label>
              <input
                required
                value={profile.name}
                onChange={(e) => setProfile({ ...profile, name: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Legal Entity Name</label>
              <input
                value={profile.legalName}
                onChange={(e) => setProfile({ ...profile, legalName: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Tax ID / GSTIN</label>
              <input
                value={profile.taxId}
                onChange={(e) => setProfile({ ...profile, taxId: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Billing Currency</label>
              <input
                required
                value={profile.currency}
                onChange={(e) => setProfile({ ...profile, currency: e.target.value.toUpperCase() })}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Primary Email</label>
              <input
                type="email"
                required
                value={profile.email}
                onChange={(e) => setProfile({ ...profile, email: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Default Receipt Format</label>
              <select
                value={profile.printingPreference}
                onChange={(e) => setProfile({ ...profile, printingPreference: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm bg-white"
              >
                <option value="A4_STANDARD">Standard A4 Tax Invoice</option>
                <option value="THERMAL_80MM">Thermal 80mm POS Receipt</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Registered Address</label>
              <input
                value={profile.address}
                onChange={(e) => setProfile({ ...profile, address: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Receipt Footer &amp; Terms</label>
              <input
                value={profile.receiptFooter}
                onChange={(e) => setProfile({ ...profile, receiptFooter: e.target.value })}
                placeholder="Thank you for your business! Subject to local jurisdiction."
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              />
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white px-5 py-2.5 text-sm font-semibold shadow-xs transition-colors"
            >
              <Save className="w-4 h-4" />
              {saving ? "Saving..." : "Save Business Profile"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
