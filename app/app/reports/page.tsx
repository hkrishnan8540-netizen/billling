"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AlertTriangle, BarChart3, CreditCard, Download, Receipt, TrendingUp, Wallet } from "lucide-react";
import { BreakdownDonut, RevenueAreaChart } from "@/components/charts/MiniCharts";
import { ErrorBanner, LoadingState } from "@/components/ui/DataState";
import { formatCurrency } from "@/lib/constants";

interface ReportsData {
  summary: {
    invoiceCount: number;
    totalRevenue: number;
    totalCollected: number;
    totalTax: number;
    totalReceivable: number;
    totalExpenses: number;
    estimatedCogs: number;
    estimatedNetProfit: number;
  };
  revenueByBranch: Array<{ branchName: string; revenue: number; count: number }>;
  revenueByDay: Array<{ date: string; revenue: number }>;
  paymentsByMethod: Array<{ method: string; amount: number }>;
  expensesByCategory: Array<{ category: string; amount: number }>;
  topProducts: Array<{ name: string; sku: string; qty: number; revenue: number }>;
  lowStockAlerts: Array<{ name: string; sku: string; branchName: string; quantity: number; threshold: number }>;
  expiringAlerts: Array<{ name: string; sku: string; branchName: string; batchNumber: string | null; expiryDate: string; quantity: number }>;
}

export default function ReportsPage() {
  const [data, setData] = useState<ReportsData | null>(null);
  const [currency, setCurrency] = useState("INR");
  const [days, setDays] = useState(30);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [repRes, meRes] = await Promise.all([
        fetch(`/api/tenant/reports?days=${days}`),
        fetch("/api/auth/me"),
      ]);
      const repJson = await repRes.json();
      const meJson = await meRes.json();
      if (!repRes.ok) throw new Error(repJson.error ?? "Failed to load reports");
      setData(repJson);
      if (meRes.ok && meJson.user) setCurrency(meJson.user.currency || "INR");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load reports");
    } finally {
      setLoading(false);
    }
  }, [days]);

  useEffect(() => {
    const id = setTimeout(() => {
      void load();
    }, 0);
    return () => clearTimeout(id);
  }, [load]);

  function exportCsv() {
    if (!data) return;
    const rows = [
      ["Metric", "Value"],
      ["Gross Revenue", String(data.summary.totalRevenue)],
      ["Collected", String(data.summary.totalCollected)],
      ["Tax", String(data.summary.totalTax)],
      ["Receivables", String(data.summary.totalReceivable)],
      ["Expenses", String(data.summary.totalExpenses)],
      ["Estimated COGS", String(data.summary.estimatedCogs)],
      ["Estimated Net Profit", String(data.summary.estimatedNetProfit)],
      [],
      ["Branch", "Revenue", "Invoices"],
      ...data.revenueByBranch.map((b) => [b.branchName, String(b.revenue), String(b.count)]),
    ];
    const csv = rows.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `nexbill-report-${days}d.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  if (loading) return <LoadingState label="Generating analytics..." />;
  if (error || !data) return <ErrorBanner message={error ?? "Unable to load"} onRetry={load} />;

  const maxBranchRev = Math.max(1, ...data.revenueByBranch.map((b) => b.revenue));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Reports &amp; Financial Analytics</h1>
          <p className="text-sm text-slate-500">
            Branch-scoped revenue, tax liability, expenses, net profit estimate, and inventory risks.
          </p>
        </div>
        <div className="flex gap-2.5">
          <select
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
            className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium"
          >
            <option value={7}>Last 7 days</option>
            <option value={30}>Last 30 days</option>
            <option value={90}>Last 90 days</option>
          </select>
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3.5 py-2 text-sm font-semibold text-slate-700"
          >
            <Download className="w-4 h-4" /> Export CSV
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs">
          <div className="flex justify-between text-xs font-medium text-slate-500">
            <span>Gross Revenue</span>
            <TrendingUp className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="text-xl font-bold text-slate-900 mt-2">
            {formatCurrency(data.summary.totalRevenue, currency)}
          </div>
          <div className="text-xs text-slate-500 mt-1">{data.summary.invoiceCount} invoices</div>
        </div>
        <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs">
          <div className="flex justify-between text-xs font-medium text-slate-500">
            <span>Collected</span>
            <CreditCard className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-xl font-bold text-slate-900 mt-2">
            {formatCurrency(data.summary.totalCollected, currency)}
          </div>
          <div className="text-xs text-slate-500 mt-1">All channels</div>
        </div>
        <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs">
          <div className="flex justify-between text-xs font-medium text-slate-500">
            <span>Tax Collected</span>
            <Receipt className="w-4 h-4 text-sky-600" />
          </div>
          <div className="text-xl font-bold text-slate-900 mt-2">
            {formatCurrency(data.summary.totalTax, currency)}
          </div>
          <div className="text-xs text-slate-500 mt-1">Output tax</div>
        </div>
        <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs">
          <div className="flex justify-between text-xs font-medium text-slate-500">
            <span>Receivables</span>
            <BarChart3 className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-xl font-bold text-slate-900 mt-2">
            {formatCurrency(data.summary.totalReceivable, currency)}
          </div>
          <div className="text-xs text-slate-500 mt-1">Credit due</div>
        </div>
        <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs">
          <div className="flex justify-between text-xs font-medium text-slate-500">
            <span>Expenses</span>
            <Wallet className="w-4 h-4 text-rose-600" />
          </div>
          <div className="text-xl font-bold text-slate-900 mt-2">
            {formatCurrency(data.summary.totalExpenses, currency)}
          </div>
          <div className="text-xs text-slate-500 mt-1">Operating costs</div>
        </div>
        <div className="rounded-2xl bg-slate-950 text-white p-4 shadow-xs">
          <div className="flex justify-between text-xs font-medium text-slate-300">
            <span>Est. Net Profit</span>
            <TrendingUp className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-xl font-bold mt-2">
            {formatCurrency(data.summary.estimatedNetProfit, currency)}
          </div>
          <div className="text-xs text-slate-400 mt-1">Net of COGS, tax &amp; expenses</div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-2xl bg-white border border-slate-200 p-5 shadow-xs space-y-3">
          <h2 className="text-base font-semibold text-slate-900">Daily Revenue Trend ({days}d)</h2>
          <RevenueAreaChart
            currency={currency}
            data={data.revenueByDay.map((d) => ({ label: d.date, value: d.revenue }))}
          />
        </div>
        <div className="lg:col-span-5 rounded-2xl bg-white border border-slate-200 p-5 shadow-xs space-y-4">
          <h2 className="text-base font-semibold text-slate-900">Payment Channel Mix</h2>
          <BreakdownDonut
            centerLabel="Collected"
            centerValue={formatCurrency(data.summary.totalCollected, currency)}
            items={data.paymentsByMethod.map((pm) => ({
              label: pm.method,
              value: pm.amount,
              displayValue: formatCurrency(pm.amount, currency),
            }))}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 rounded-2xl bg-white border border-slate-200 p-5 shadow-xs space-y-4">
          <h2 className="text-base font-semibold text-slate-900">Revenue by Branch</h2>
          {data.revenueByBranch.length === 0 ? (
            <p className="text-xs text-slate-500">No branch revenue recorded in this window.</p>
          ) : (
            <div className="space-y-3">
              {data.revenueByBranch.map((b) => (
                <div key={b.branchName}>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="font-medium text-slate-800">
                      {b.branchName} ({b.count} inv)
                    </span>
                    <span className="font-semibold text-slate-900">
                      {formatCurrency(b.revenue, currency)}
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-indigo-600"
                      style={{ width: `${Math.max(5, (b.revenue / maxBranchRev) * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}

          <h3 className="text-sm font-semibold text-slate-900 pt-3 border-t border-slate-100">
            Collections by Payment Method
          </h3>
          <div className="grid grid-cols-2 gap-2.5 text-xs">
            {data.paymentsByMethod.map((pm) => (
              <div key={pm.method} className="rounded-xl border border-slate-200 p-3">
                <div className="text-slate-500">{pm.method}</div>
                <div className="text-sm font-bold text-slate-900 mt-0.5">
                  {formatCurrency(pm.amount, currency)}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-6 rounded-2xl bg-white border border-slate-200 p-5 shadow-xs space-y-4">
          <h2 className="text-base font-semibold text-slate-900">Top Selling Products</h2>
          <div className="divide-y divide-slate-100 text-xs">
            {data.topProducts.map((tp) => (
              <div key={tp.sku + tp.name} className="py-2.5 flex justify-between items-center">
                <div>
                  <div className="font-semibold text-slate-900">{tp.name}</div>
                  <div className="font-mono text-slate-400">{tp.sku} • Qty {tp.qty}</div>
                </div>
                <div className="font-bold text-slate-900">{formatCurrency(tp.revenue, currency)}</div>
              </div>
            ))}
          </div>

          {data.expensesByCategory.length > 0 && (
            <>
              <h3 className="text-sm font-semibold text-slate-900 pt-3 border-t border-slate-100">
                Expenses by Category
              </h3>
              <div className="grid grid-cols-2 gap-2 text-xs">
                {data.expensesByCategory.map((ex) => (
                  <div key={ex.category} className="rounded-xl border border-slate-200 p-3">
                    <div className="text-slate-500">{ex.category}</div>
                    <div className="text-sm font-bold text-rose-700 mt-0.5">
                      {formatCurrency(ex.amount, currency)}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      {(data.lowStockAlerts.length > 0 || data.expiringAlerts.length > 0) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {data.lowStockAlerts.length > 0 && (
            <div className="rounded-2xl bg-amber-50/70 border border-amber-200 p-5 space-y-2">
              <div className="flex items-center gap-2 text-sm font-bold text-amber-900">
                <AlertTriangle className="w-4 h-4 text-amber-600" /> Low Stock Alerts
              </div>
              {data.lowStockAlerts.map((a, idx) => (
                <div key={idx} className="text-xs text-amber-900 flex justify-between">
                  <span>
                    {a.name} ({a.branchName})
                  </span>
                  <strong>
                    {a.quantity} left (min {a.threshold})
                  </strong>
                </div>
              ))}
            </div>
          )}

          {data.expiringAlerts.length > 0 && (
            <div className="rounded-2xl bg-rose-50/70 border border-rose-200 p-5 space-y-2">
              <div className="flex items-center gap-2 text-sm font-bold text-rose-900">
                <AlertTriangle className="w-4 h-4 text-rose-600" /> Near-Expiry Batch Alerts (30d)
              </div>
              {data.expiringAlerts.map((a, idx) => (
                <div key={idx} className="text-xs text-rose-900 flex justify-between">
                  <span>
                    {a.name} • Batch {a.batchNumber ?? "-"} ({a.branchName})
                  </span>
                  <strong>{new Date(a.expiryDate).toLocaleDateString()}</strong>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
