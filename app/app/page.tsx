"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Boxes,
  CreditCard,
  Gauge,
  Package,
  Receipt,
  Store,
  Users,
} from "lucide-react";
import { Badge, statusTone } from "@/components/ui/Badge";
import { ErrorBanner, LoadingState } from "@/components/ui/DataState";
import { formatCurrency, ROLE_LABELS } from "@/lib/constants";
import type { SessionUser } from "@/lib/auth";
import type { TenantUsageSummary } from "@/lib/subscription";

interface InvoiceRow {
  id: string;
  invoiceNumber: string;
  sectorCode: string;
  status: string;
  grandTotal: string;
  balanceDue: string;
  issuedAt: string;
  branch: { name: string; code: string };
  customer: { name: string } | null;
}

export default function WorkspaceHomePage() {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [usage, setUsage] = useState<TenantUsageSummary | null>(null);
  const [invoices, setInvoices] = useState<InvoiceRow[]>([]);
  const [lowStockCount, setLowStockCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [meRes, invRes, invtRes] = await Promise.all([
        fetch("/api/auth/me"),
        fetch("/api/tenant/invoices?pageSize=6"),
        fetch("/api/tenant/inventory?lowStockOnly=true"),
      ]);
      const meJson = await meRes.json();
      const invJson = await invRes.json();
      const invtJson = await invtRes.json();
      if (!meRes.ok) throw new Error(meJson.error ?? "Failed to load session");

      setUser(meJson.user);
      setUsage(meJson.usage);
      if (invRes.ok) setInvoices(invJson.invoices ?? []);
      if (invtRes.ok) setLowStockCount((invtJson.items ?? []).length);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load dashboard");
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

  if (loading) return <LoadingState label="Loading your workspace..." />;
  if (error || !user) return <ErrorBanner message={error ?? "Unable to load"} onRetry={load} />;

  const isOwner = user.role === "CLIENT_OWNER";
  const hasPerm = (p: string) => isOwner || user.permissions.includes(p);
  const currency = user.currency || "INR";

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Welcome back, {user.fullName}
          </h1>
          <p className="text-sm text-slate-500">
            {user.tenantName} • {ROLE_LABELS[user.role]}
            {user.assignedBranches.length > 0 &&
              ` • Branch Access: ${user.assignedBranches.map((b) => b.branchName).join(", ")}`}
          </p>
        </div>
        {hasPerm("billing:create") && (
          <Link
            href="/app/billing"
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white px-4 py-2.5 text-sm font-semibold shadow-xs transition-colors"
          >
            <Receipt className="w-4 h-4" /> Open POS &amp; New Invoice
          </Link>
        )}
      </div>

      {isOwner && !user.onboardingCompleted && (
        <div className="rounded-2xl bg-blue-50 border border-blue-200 p-5 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-blue-950">First-Login Business Setup Checklist</h2>
              <p className="text-xs text-blue-800">
                Complete your initial store configuration before starting daily branch billing.
              </p>
            </div>
            <button
              type="button"
              onClick={async () => {
                await fetch("/api/tenant/profile", {
                  method: "PATCH",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    name: user.tenantName ?? "My Business",
                    email: user.email,
                    currency: user.currency,
                    onboardingCompleted: true,
                  }),
                });
                void load();
              }}
              className="rounded-xl bg-blue-600 text-white px-4 py-2 text-xs font-semibold hover:bg-blue-700"
            >
              Mark Setup Complete
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 text-xs">
            <Link href="/app/subscription" className="rounded-xl bg-white border border-blue-200 p-3 font-medium text-blue-950 hover:bg-blue-100/50">
              1. Business Profile &amp; Tax
            </Link>
            <Link href="/app/shops" className="rounded-xl bg-white border border-blue-200 p-3 font-medium text-blue-950 hover:bg-blue-100/50">
              2. Shops &amp; Branches
            </Link>
            <Link href="/app/employees" className="rounded-xl bg-white border border-blue-200 p-3 font-medium text-blue-950 hover:bg-blue-100/50">
              3. Staff &amp; Permissions
            </Link>
            <Link href="/app/products" className="rounded-xl bg-white border border-blue-200 p-3 font-medium text-blue-950 hover:bg-blue-100/50">
              4. Products &amp; Start Billing
            </Link>
          </div>
        </div>
      )}

      {/* Executive KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="billing-kpi">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Enabled Sectors</span>
            <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
              <Store className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {user.enabledSectors.map((s) => (
              <Badge key={s.sectorId} tone="indigo">
                {s.name}
              </Badge>
            ))}
          </div>
          <div className="text-xs text-slate-500 mt-2.5 tabular-nums">
            {usage ? `${usage.meters.shops.used} Shops • ${usage.meters.branches.used} Branches` : ""}
          </div>
        </div>

        <div className="billing-kpi">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Monthly Invoices</span>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <Receipt className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-2 tabular-nums">
            {usage ? usage.meters.invoices.used.toLocaleString() : invoices.length}
            {usage && (
              <span className="text-sm font-normal text-slate-400">
                {" "}
                / {usage.meters.invoices.isUnlimited || usage.meters.invoices.limit < 0 ? "Unlimited" : usage.meters.invoices.limit.toLocaleString()}
              </span>
            )}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {usage?.planName ?? "Active Plan"} ({usage?.subscriptionStatus})
          </div>
        </div>

        <div className="billing-kpi">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Products Catalog</span>
            <div className="w-8 h-8 rounded-lg bg-sky-50 text-sky-600 flex items-center justify-center">
              <Package className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-2 tabular-nums">
            {usage ? usage.meters.products.used.toLocaleString() : "-"}
            {usage && (
              <span className="text-sm font-normal text-slate-400">
                {" "}
                / {usage.meters.products.isUnlimited || usage.meters.products.limit < 0 ? "Unlimited" : usage.meters.products.limit.toLocaleString()}
              </span>
            )}
          </div>
          <div className="text-xs text-slate-500 mt-1">Sector-configured SKUs &amp; services</div>
        </div>

        <div className="billing-kpi">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Low Stock Alerts</span>
            <div
              className={`w-8 h-8 rounded-lg flex items-center justify-center ${
                lowStockCount > 0 ? "bg-amber-50 text-amber-600" : "bg-emerald-50 text-emerald-600"
              }`}
            >
              <AlertTriangle className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-2 tabular-nums">{lowStockCount}</div>
          <Link href="/app/inventory" className="text-xs font-semibold text-blue-600 hover:underline mt-1 inline-block">
            Inspect branch inventory →
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Recent Invoices Ledger */}
        <div className="lg:col-span-7 billing-card overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200/80 flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">Recent Invoices</h2>
            <Link href="/app/billing" className="text-xs font-semibold text-blue-600 hover:underline">
              Open Billing Ledger →
            </Link>
          </div>
          <div className="divide-y divide-slate-100">
            {invoices.length === 0 ? (
              <div className="p-8 text-sm text-slate-500 text-center">No invoices recorded yet.</div>
            ) : (
              invoices.map((inv) => (
                <div key={inv.id} className="px-5 py-3.5 flex items-center justify-between gap-4 text-sm hover:bg-slate-50/70 transition-colors">
                  <div>
                    <div className="font-mono font-semibold text-slate-900">{inv.invoiceNumber}</div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {inv.customer?.name ?? "Walk-in"} • {inv.branch.name} • {inv.sectorCode}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-bold text-slate-900 tabular-nums">
                      {formatCurrency(inv.grandTotal, currency)}
                    </div>
                    <div className="mt-0.5">
                      <Badge tone={statusTone(inv.status)}>{inv.status}</Badge>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Usage-Based Subscription Meter & Quick Shortcuts */}
        <div className="lg:col-span-5 space-y-5">
          {usage && (isOwner || hasPerm("reports:view")) && (
            <div className="billing-card p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Gauge className="w-4 h-4 text-blue-600" /> {usage.planName} Usage
                </h2>
                <Link href="/app/subscription" className="text-xs font-semibold text-blue-600 hover:underline">
                  Manage Plan →
                </Link>
              </div>

              <div className="rounded-xl bg-slate-50 border border-slate-200/70 p-3 flex items-center justify-between text-xs tabular-nums">
                <div>
                  <span className="text-slate-500">Est. Cycle Bill</span>
                  <div className="text-base font-bold text-slate-900">
                    {formatCurrency(usage.estimatedTotalAmount, currency)}
                  </div>
                </div>
                <div className="text-right">
                  <span className="text-slate-500">Metered Overage</span>
                  <div
                    className={`font-semibold ${
                      usage.estimatedOverageAmount > 0 ? "text-amber-700" : "text-emerald-700"
                    }`}
                  >
                    {usage.estimatedOverageAmount > 0
                      ? `+${formatCurrency(usage.estimatedOverageAmount, currency)}`
                      : "Within Included Quota"}
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                {Object.values(usage.meters)
                  .filter((m) => m.resource === "invoices" || m.resource === "products" || m.resource === "storageMb")
                  .map((m) => (
                    <div key={m.resource}>
                      <div className="flex justify-between text-xs mb-1 tabular-nums">
                        <span className="text-slate-600 font-medium">{m.label}</span>
                        <span className="font-semibold text-slate-900">
                          {m.used.toLocaleString()} / {m.isUnlimited || m.limit < 0 ? "Unlimited" : m.limit.toLocaleString()}
                        </span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            m.percentUsed >= 95 ? "bg-rose-500" : m.percentUsed >= 75 ? "bg-amber-500" : "bg-blue-600"
                          }`}
                          style={{ width: `${m.percentUsed}%` }}
                        />
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          )}

          <div className="billing-card p-5">
            <h2 className="text-base font-bold text-slate-900 mb-3">Quick Shortcuts</h2>
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              {hasPerm("billing:create") && (
                <Link
                  href="/app/billing"
                  className="flex items-center justify-between rounded-xl border border-slate-200 p-3 hover:bg-slate-50 font-semibold text-slate-800 transition-colors"
                >
                  <span className="flex items-center gap-2"><Receipt className="w-4 h-4 text-blue-600" /> POS Billing</span>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                </Link>
              )}
              {hasPerm("inventory:manage") && (
                <Link
                  href="/app/inventory"
                  className="flex items-center justify-between rounded-xl border border-slate-200 p-3 hover:bg-slate-50 font-semibold text-slate-800 transition-colors"
                >
                  <span className="flex items-center gap-2"><Boxes className="w-4 h-4 text-emerald-600" /> Stock</span>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                </Link>
              )}
              {hasPerm("customers:manage") && (
                <Link
                  href="/app/customers"
                  className="flex items-center justify-between rounded-xl border border-slate-200 p-3 hover:bg-slate-50 font-semibold text-slate-800 transition-colors"
                >
                  <span className="flex items-center gap-2"><Users className="w-4 h-4 text-sky-600" /> Customers</span>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                </Link>
              )}
              {(isOwner || hasPerm("settings:manage")) && (
                <Link
                  href="/app/subscription"
                  className="flex items-center justify-between rounded-xl border border-slate-200 p-3 hover:bg-slate-50 font-semibold text-slate-800 transition-colors"
                >
                  <span className="flex items-center gap-2"><CreditCard className="w-4 h-4 text-amber-600" /> Usage Plan</span>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                </Link>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
