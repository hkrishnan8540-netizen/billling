"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowUpRight,
  Building2,
  CreditCard,
  FileText,
  Layers,
  Receipt,
  Store,
} from "lucide-react";
import { Badge, statusTone } from "@/components/ui/Badge";
import { BreakdownDonut } from "@/components/charts/MiniCharts";
import { ErrorBanner, LoadingState } from "@/components/ui/DataState";
import { formatCurrency } from "@/lib/constants";

interface OverviewData {
  kpis: {
    totalClients: number;
    activeClients: number;
    trialClients: number;
    suspendedClients: number;
    totalSectors: number;
    totalPlans: number;
    totalShops: number;
    totalBranches: number;
    totalInvoices: number;
    mrr: number;
    collectedRevenue: number;
    collectedOverage: number;
  };
  sectorBreakdown: Array<{ id: string; code: string; name: string; clients: number; shops: number }>;
  clientSummaries: Array<{
    id: string;
    name: string;
    slug: string;
    status: string;
    primarySector: string;
    planName: string;
    estimatedTotal: number;
    estimatedOverage: number;
    shops: number;
    branches: number;
    employees: number;
    invoices: number;
    invoiceQuotaPct: number;
  }>;
  recentLogs: Array<{
    id: string;
    action: string;
    actorEmail: string | null;
    summary: string;
    createdAt: string;
  }>;
}

export default function AdminOverviewPage() {
  const [data, setData] = useState<OverviewData | null>(null);
  const [pendingUpgrades, setPendingUpgrades] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [res, upgRes] = await Promise.all([
        fetch("/api/admin/overview"),
        fetch("/api/admin/upgrade-requests"),
      ]);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Failed to load overview");
      setData(json);
      if (upgRes.ok) {
        const upgJson = await upgRes.json();
        setPendingUpgrades((upgJson.requests ?? []).length);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load overview");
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

  if (loading) return <LoadingState label="Loading platform telemetry..." />;
  if (error || !data) return <ErrorBanner message={error ?? "Unable to load"} onRetry={load} />;

  const { kpis } = data;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Platform Executive Overview</h1>
          <p className="text-sm text-slate-500">
            Real-time multi-tenant subscription revenue, metered usage health, and sector adoption.
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          {pendingUpgrades > 0 && (
            <Link
              href="/admin/clients"
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 px-3.5 py-2 text-xs font-semibold"
            >
              {pendingUpgrades} Pending Upgrade{pendingUpgrades > 1 ? "s" : ""}
            </Link>
          )}
          <Link
            href="/admin/plans"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 px-3.5 py-2 text-xs font-semibold"
          >
            {kpis.totalPlans} Active Plans
          </Link>
          <Link
            href="/admin/clients"
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 text-sm font-semibold shadow-xs transition-colors"
          >
            Manage Clients <ArrowUpRight className="w-4 h-4" />
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="billing-kpi">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
            <span>Monthly Recurring (MRR)</span>
            <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
              <CreditCard className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-2 tabular-nums">
            {formatCurrency(kpis.mrr)}
          </div>
          <div className="text-xs text-slate-500 mt-1 tabular-nums">
            Collected: {formatCurrency(kpis.collectedRevenue)} (Overage {formatCurrency(kpis.collectedOverage)})
          </div>
        </div>

        <div className="billing-kpi">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
            <span>Client Organizations</span>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <Building2 className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-2 tabular-nums">{kpis.totalClients}</div>
          <div className="text-xs text-slate-500 mt-1">
            {kpis.activeClients} Active • {kpis.trialClients} Trial • {kpis.suspendedClients} Suspended
          </div>
        </div>

        <div className="billing-kpi">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
            <span>Shops &amp; Branches</span>
            <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
              <Store className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-2 tabular-nums">
            {kpis.totalShops} / {kpis.totalBranches}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Across {kpis.totalSectors} sectors &amp; {kpis.totalPlans} usage plans
          </div>
        </div>

        <div className="billing-kpi">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
            <span>Platform Invoices</span>
            <div className="w-8 h-8 rounded-lg bg-sky-50 text-sky-600 flex items-center justify-center">
              <Receipt className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-2 tabular-nums">
            {kpis.totalInvoices.toLocaleString()}
          </div>
          <div className="text-xs text-slate-500 mt-1">Tenant-isolated billing transactions</div>
        </div>
      </div>

      {/* Sector Distribution Donut + Audit Feed */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 billing-card p-5">
          <div className="flex items-center justify-between mb-5">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Layers className="w-4 h-4 text-blue-600" /> Sector Footprint
            </h2>
            <Link href="/admin/sectors" className="text-xs font-semibold text-blue-600 hover:underline">
              Configure
            </Link>
          </div>
          <BreakdownDonut
            centerLabel="Sectors"
            centerValue={String(kpis.totalSectors)}
            items={data.sectorBreakdown.map((s) => ({
              label: s.name,
              value: s.clients,
              displayValue: `${s.clients} clients (${s.shops} shops)`,
            }))}
          />
        </div>

        <div className="lg:col-span-7 billing-card p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <FileText className="w-4 h-4 text-blue-600" /> Recent Platform Audit Activity
            </h2>
            <Link href="/admin/audit-logs" className="text-xs font-semibold text-blue-600 hover:underline">
              View all logs
            </Link>
          </div>
          <div className="divide-y divide-slate-100">
            {data.recentLogs.map((log) => (
              <div key={log.id} className="py-2.5 flex items-start justify-between gap-3 text-xs">
                <div>
                  <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 mr-2">
                    {log.action}
                  </span>
                  <span className="text-slate-800 font-medium">{log.summary}</span>
                  <div className="text-slate-400 mt-0.5">{log.actorEmail ?? "System"}</div>
                </div>
                <span className="text-slate-400 whitespace-nowrap tabular-nums">
                  {new Date(log.createdAt).toLocaleDateString()}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Client Usage & Health Table */}
      <div className="billing-card overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200/80 flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <Activity className="w-4 h-4 text-blue-600" /> Client Usage, Health &amp; Subscription Meter
          </h2>
          <Link href="/admin/clients" className="text-xs font-semibold text-blue-600 hover:underline">
            All Clients →
          </Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
              <tr>
                <th className="px-5 py-3 font-semibold">Client</th>
                <th className="px-5 py-3 font-semibold">Sector</th>
                <th className="px-5 py-3 font-semibold">Plan</th>
                <th className="px-5 py-3 font-semibold">Status &amp; Health</th>
                <th className="px-5 py-3 font-semibold">Shops / Branches</th>
                <th className="px-5 py-3 font-semibold">Invoice Quota</th>
                <th className="px-5 py-3 font-semibold text-right">Est. Cycle Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.clientSummaries.map((c) => {
                const health =
                  c.status === "SUSPENDED" || c.status === "EXPIRED"
                    ? "Action Needed"
                    : c.invoiceQuotaPct >= 85
                      ? "Near Quota"
                      : "Healthy";
                return (
                  <tr key={c.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3 font-semibold text-slate-900">{c.name}</td>
                    <td className="px-5 py-3 text-slate-600">{c.primarySector}</td>
                    <td className="px-5 py-3 text-slate-700 font-medium">{c.planName}</td>
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-1.5">
                        <Badge tone={statusTone(c.status)}>{c.status}</Badge>
                        <Badge
                          tone={
                            health === "Healthy" ? "emerald" : health === "Near Quota" ? "amber" : "rose"
                          }
                        >
                          {health}
                        </Badge>
                      </div>
                    </td>
                    <td className="px-5 py-3 text-slate-600 tabular-nums">
                      {c.shops} / {c.branches} ({c.employees} staff)
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-2">
                        <div className="w-20 h-1.5 rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              c.invoiceQuotaPct > 90 ? "bg-rose-500" : "bg-emerald-500"
                            }`}
                            style={{ width: `${c.invoiceQuotaPct}%` }}
                          />
                        </div>
                        <span className="text-xs text-slate-600 tabular-nums">{c.invoiceQuotaPct}%</span>
                      </div>
                    </td>
                    <td className="px-5 py-3 text-right font-semibold text-slate-900 tabular-nums">
                      {formatCurrency(c.estimatedTotal)}
                      {c.estimatedOverage > 0 && (
                        <div className="text-[11px] font-normal text-amber-600">
                          +{formatCurrency(c.estimatedOverage)} overage
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
