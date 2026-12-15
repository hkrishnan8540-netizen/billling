"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Calculator, CheckCircle2, Gauge, Layers, Sparkles } from "lucide-react";
import { formatCurrency } from "@/lib/constants";

interface SectorItem {
  id: string;
  code: string;
  name: string;
  description: string | null;
  modules: string[];
}

interface PlanItem {
  id: string;
  code: string;
  name: string;
  description: string | null;
  monthlyPrice: number;
  quarterlyPrice: number;
  halfYearlyPrice: number;
  yearlyPrice: number;
  durationDays: number;
  maxInvoicesPerMonth: number;
  maxProducts: number;
  maxStorageMb: number;
  allowOverage: boolean;
  overageInvoicePrice: number;
  overageProductPrice: number;
  overageStorageMbPrice: number;
  advancedFeatures: string[];
}

const SECTOR_HIGHLIGHTS: Record<string, string[]> = {
  RETAIL: [
    "Enter-to-scan SKU/barcode POS checkout",
    "Customer loyalty points & multi-payment split",
    "Instant GST slabs & auditable credit-note refunds",
  ],
  PHARMACY: [
    "Batch & expiry date tracking with 30-day risk alerts",
    "Doctor & Prescription (Rx) capture on invoices",
    "Controlled drug flags & unit/strip pricing",
  ],
  RESTAURANT: [
    "Dine-in, Takeaway, Delivery & Lodge Room Stay folios",
    "Table KOT tracking plus Room #, Check-In/Out & Nights billing",
    "Room service orders, split payments & service charges",
  ],
  ELECTRONICS: [
    "Serial number / IMEI capture per line item",
    "Automatic warranty duration tracking on receipts",
    "Service & repair diagnostic job references",
  ],
  TEXTILE: [
    "Size, colour & fabric variant catalog tracking",
    "Barcode counter POS with seasonal GST slabs",
    "Auditable size-exchange & return workflows",
  ],
  WHOLESALE: [
    "Automatic tiered B2B pricing above min qty",
    "Customer credit limits & outstanding balance ledger",
    "Multi-branch supplier purchase order receiving",
  ],
  SERVICES: [
    "Create Quotations without deducting stock or quota",
    "1-click Quotation → Finalized Invoice conversion",
    "Retainer, hourly & engagement milestone billing",
  ],
};

type BillingTerm = "MONTHLY" | "QUARTERLY" | "YEARLY";

export function InteractiveShowcase({
  sectors,
  plans,
}: {
  sectors: SectorItem[];
  plans: PlanItem[];
}) {
  const [activeSectorCode, setActiveSectorCode] = useState(sectors[0]?.code ?? "RETAIL");
  const [term, setTerm] = useState<BillingTerm>("MONTHLY");

  // Interactive Usage Estimator State
  const [estInvoices, setEstInvoices] = useState(1800);
  const [estProducts, setEstProducts] = useState(650);
  const [estStorageMb, setEstStorageMb] = useState(500);

  const activeSector = sectors.find((s) => s.code === activeSectorCode) ?? sectors[0];
  const highlights = SECTOR_HIGHLIGHTS[activeSector?.code ?? ""] ?? [];

  const estimatorComparison = useMemo(() => {
    return plans.map((p) => {
      const fitsHardCap =
        estInvoices <= p.maxInvoicesPerMonth &&
        estProducts <= p.maxProducts &&
        estStorageMb <= p.maxStorageMb;

      const eligible = p.allowOverage || fitsHardCap;
      const invOverage = Math.max(0, estInvoices - p.maxInvoicesPerMonth);
      const prodOverage = Math.max(0, estProducts - p.maxProducts);
      const storageOverage = Math.max(0, estStorageMb - p.maxStorageMb);

      const overageCost = p.allowOverage
        ? Number(
            (
              invOverage * p.overageInvoicePrice +
              prodOverage * p.overageProductPrice +
              storageOverage * p.overageStorageMbPrice
            ).toFixed(2)
          )
        : 0;

      const totalMonthly = Number((p.monthlyPrice + overageCost).toFixed(2));
      return { plan: p, eligible, overageCost, totalMonthly, invOverage, prodOverage, storageOverage };
    });
  }, [plans, estInvoices, estProducts, estStorageMb]);

  const bestFitPlanId = useMemo(() => {
    const eligible = estimatorComparison.filter((c) => c.eligible);
    if (eligible.length === 0) return plans[plans.length - 1]?.id ?? "";
    const sorted = [...eligible].sort((a, b) => a.totalMonthly - b.totalMonthly);
    return sorted[0]?.plan.id ?? "";
  }, [estimatorComparison, plans]);

  return (
    <>
      {/* 4 Usage-Based Subscription Plans */}
      <section id="pricing" className="max-w-7xl mx-auto px-4 sm:px-6 py-14">
        <div className="text-center max-w-3xl mx-auto mb-9">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-700 uppercase tracking-wider mb-2">
            <Gauge className="w-3.5 h-3.5" /> Usage-Based Subscription Architecture
          </div>
          <h2 className="text-2xl sm:text-4xl font-bold text-slate-900 tracking-tight">
            4 Clear Plans That Scale With Your Billing Volume
          </h2>
          <p className="text-slate-600 mt-2.5 text-sm sm:text-base">
            Every paid tier includes generous monthly invoice, product catalog, and storage allowances—plus transparent per-unit pay-as-you-grow overage rates so billing never stops during peak sales.
          </p>

          <div className="mt-6 inline-flex items-center rounded-xl bg-slate-200/80 p-1 text-xs font-semibold">
            {(
              [
                { id: "MONTHLY", label: "Monthly" },
                { id: "QUARTERLY", label: "Quarterly (Save ~7%)" },
                { id: "YEARLY", label: "Yearly (2 Months Free)" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setTerm(opt.id)}
                className={`px-4 py-2 rounded-lg transition-all ${
                  term === opt.id ? "bg-white text-slate-900 shadow-xs" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">
          {plans.map((p) => {
            const featured = p.code === "GROWTH";
            const price =
              term === "YEARLY" ? p.yearlyPrice : term === "QUARTERLY" ? p.quarterlyPrice : p.monthlyPrice;
            const suffix = term === "YEARLY" ? "/yr" : term === "QUARTERLY" ? "/qtr" : "/mo";

            return (
              <div
                key={p.id}
                className={`rounded-2xl bg-white p-6 border flex flex-col justify-between transition-all ${
                  featured
                    ? "border-blue-600 ring-2 ring-blue-600/15 shadow-lg relative"
                    : "border-slate-200/90 shadow-xs hover:border-slate-300"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                      {p.code}
                    </span>
                    {featured ? (
                      <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-blue-600 text-white">
                        Most Popular
                      </span>
                    ) : p.allowOverage ? (
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200/80">
                        Usage Metered
                      </span>
                    ) : (
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                        14-Day Sandbox
                      </span>
                    )}
                  </div>

                  <h3 className="text-xl font-bold text-slate-900 mt-3">{p.name}</h3>
                  <p className="text-xs text-slate-500 mt-1 min-h-9 leading-relaxed">{p.description}</p>

                  <div className="mt-4 pb-4 border-b border-slate-100 flex items-baseline gap-1">
                    <span className="text-3xl font-bold text-slate-900 tabular-nums">
                      {formatCurrency(price)}
                    </span>
                    <span className="text-xs font-medium text-slate-500">{suffix}</span>
                  </div>

                  <div className="mt-4 space-y-2.5 text-xs text-slate-700">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Included Monthly Usage
                    </div>
                    <div className="flex items-center justify-between py-1 border-b border-slate-100/80">
                      <span className="text-slate-600">Invoices / month</span>
                      <span className="font-bold text-slate-900 tabular-nums">
                        {p.maxInvoicesPerMonth.toLocaleString()}
                      </span>
                    </div>
                    <div className="flex items-center justify-between py-1 border-b border-slate-100/80">
                      <span className="text-slate-600">Catalog SKUs</span>
                      <span className="font-bold text-slate-900 tabular-nums">
                        {p.maxProducts.toLocaleString()}
                      </span>
                    </div>
                    <div className="flex items-center justify-between py-1 border-b border-slate-100/80">
                      <span className="text-slate-600">Cloud Storage</span>
                      <span className="font-bold text-slate-900 tabular-nums">
                        {p.maxStorageMb >= 1024 ? `${(p.maxStorageMb / 1024).toFixed(0)} GB` : `${p.maxStorageMb} MB`}
                      </span>
                    </div>

                    <div className="pt-2">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                        Pay-As-You-Grow Overage Rates
                      </div>
                      {p.allowOverage ? (
                        <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-2.5 space-y-1 text-[11px] text-slate-700 tabular-nums">
                          <div className="flex justify-between">
                            <span>Extra Invoice</span>
                            <span className="font-semibold text-blue-700">+{formatCurrency(p.overageInvoicePrice)}</span>
                          </div>
                          <div className="flex justify-between">
                            <span>Extra Product SKU</span>
                            <span className="font-semibold text-blue-700">+{formatCurrency(p.overageProductPrice)}</span>
                          </div>
                          <div className="flex justify-between">
                            <span>Extra Storage / MB</span>
                            <span className="font-semibold text-blue-700">+{formatCurrency(p.overageStorageMbPrice)}</span>
                          </div>
                        </div>
                      ) : (
                        <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-2.5 text-[11px] text-slate-500">
                          Hard cap at {p.maxInvoicesPerMonth} invoices during 14-day evaluation.
                        </div>
                      )}
                    </div>

                    {p.advancedFeatures.length > 0 && (
                      <div className="pt-2 space-y-1.5">
                        {p.advancedFeatures.slice(0, 4).map((feat) => (
                          <div key={feat} className="flex items-center gap-2 text-[11px] text-slate-700">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            <span>{feat.replace(/_/g, " ")}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <Link
                  href="/login"
                  className={`mt-6 w-full inline-flex items-center justify-center gap-1.5 rounded-xl text-xs font-semibold py-2.5 transition-colors ${
                    featured
                      ? "bg-blue-600 hover:bg-blue-700 text-white shadow-sm"
                      : "bg-slate-900 hover:bg-slate-800 text-white"
                  }`}
                >
                  Start With {p.name} <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            );
          })}
        </div>
      </section>

      {/* Interactive Usage Cost Estimator */}
      <section id="estimator" className="max-w-7xl mx-auto px-4 sm:px-6 pb-14">
        <div className="rounded-3xl bg-white border border-slate-200/90 shadow-sm p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-5 space-y-5">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-700 uppercase tracking-wider mb-1.5">
                <Calculator className="w-3.5 h-3.5" /> Usage Bill Simulator
              </div>
              <h3 className="text-xl font-bold text-slate-900">Estimate Your Monthly Usage Bill</h3>
              <p className="text-xs text-slate-500 mt-1">
                Slide your expected monthly volume to see how base subscription + metered overage behaves across the 4 plans.
              </p>
            </div>

            <div className="space-y-4 text-xs">
              <div>
                <div className="flex justify-between font-semibold text-slate-700 mb-1.5">
                  <span>Monthly Invoices</span>
                  <span className="font-mono text-blue-700 tabular-nums">{estInvoices.toLocaleString()}</span>
                </div>
                <input
                  type="range"
                  min={50}
                  max={30000}
                  step={50}
                  value={estInvoices}
                  onChange={(e) => setEstInvoices(Number(e.target.value))}
                  className="w-full accent-blue-600"
                />
              </div>
              <div>
                <div className="flex justify-between font-semibold text-slate-700 mb-1.5">
                  <span>Active Products / SKUs</span>
                  <span className="font-mono text-blue-700 tabular-nums">{estProducts.toLocaleString()}</span>
                </div>
                <input
                  type="range"
                  min={50}
                  max={22000}
                  step={50}
                  value={estProducts}
                  onChange={(e) => setEstProducts(Number(e.target.value))}
                  className="w-full accent-blue-600"
                />
              </div>
              <div>
                <div className="flex justify-between font-semibold text-slate-700 mb-1.5">
                  <span>Receipt &amp; Data Storage</span>
                  <span className="font-mono text-blue-700 tabular-nums">{estStorageMb.toLocaleString()} MB</span>
                </div>
                <input
                  type="range"
                  min={100}
                  max={12000}
                  step={64}
                  value={estStorageMb}
                  onChange={(e) => setEstStorageMb(Number(e.target.value))}
                  className="w-full accent-blue-600"
                />
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {estimatorComparison.map(({ plan, eligible, overageCost, totalMonthly }) => {
              const isBest = plan.id === bestFitPlanId;
              return (
                <div
                  key={plan.id}
                  className={`rounded-2xl border p-4 transition-all ${
                    !eligible
                      ? "bg-slate-50 border-slate-200 opacity-60"
                      : isBest
                        ? "bg-blue-50/70 border-blue-500 ring-1 ring-blue-500/30"
                        : "bg-white border-slate-200"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="text-sm font-bold text-slate-900">{plan.name}</span>
                    {isBest && (
                      <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-blue-600 text-white">
                        Best Value
                      </span>
                    )}
                    {!eligible && (
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-rose-50 text-rose-700">
                        Exceeds Cap
                      </span>
                    )}
                  </div>
                  <div className="text-2xl font-bold text-slate-900 tabular-nums">
                    {eligible ? formatCurrency(totalMonthly) : "Upgrade Needed"}
                    {eligible && <span className="text-xs font-normal text-slate-500">/mo</span>}
                  </div>
                  {eligible && (
                    <div className="mt-2 text-[11px] text-slate-600 space-y-0.5 tabular-nums">
                      <div>Base Plan: {formatCurrency(plan.monthlyPrice)}</div>
                      <div className={overageCost > 0 ? "text-amber-700 font-semibold" : "text-emerald-700"}>
                        Metered Overage: {overageCost > 0 ? `+${formatCurrency(overageCost)}` : "₹0.00 (Within Quota)"}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Interactive Sector Explorer */}
      <section id="sectors" className="max-w-7xl mx-auto px-4 sm:px-6 pb-16">
        <div className="text-center max-w-2xl mx-auto mb-8">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-700 uppercase tracking-wider mb-2">
            <Sparkles className="w-3.5 h-3.5" /> Interactive Sector Engine
          </div>
          <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            One Platform. Tailored Workflows for 7 Industries.
          </h2>
          <p className="text-slate-600 mt-2 text-sm sm:text-base">
            Click any sector below to inspect the live billing, compliance, and stock modules.
          </p>
        </div>

        <div className="flex flex-wrap justify-center gap-2 mb-6">
          {sectors.map((s) => {
            const active = s.code === activeSector?.code;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setActiveSectorCode(s.code)}
                className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all border ${
                  active
                    ? "bg-blue-600 text-white border-blue-600 shadow-sm"
                    : "bg-white text-slate-700 border-slate-200 hover:border-blue-300"
                }`}
              >
                {s.name}
              </button>
            );
          })}
        </div>

        {activeSector && (
          <div className="rounded-3xl bg-white border border-slate-200/90 shadow-sm p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-7 space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 border border-blue-100 flex items-center justify-center">
                  <Layers className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-lg font-bold text-slate-900">{activeSector.name}</div>
                  <div className="text-xs font-mono text-slate-400">SECTOR CODE: {activeSector.code}</div>
                </div>
              </div>
              <p className="text-sm text-slate-600 leading-relaxed">{activeSector.description}</p>
              <div className="space-y-2 pt-1">
                {highlights.map((h) => (
                  <div key={h} className="flex items-start gap-2 text-sm text-slate-800">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    <span>{h}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-5 rounded-2xl bg-[#0b1120] text-white p-6 space-y-4">
              <div className="text-xs uppercase tracking-wider text-blue-300 font-semibold">
                Configurable Sector Modules
              </div>
              <div className="flex flex-wrap gap-2">
                {activeSector.modules.map((m) => (
                  <span
                    key={m}
                    className="px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-xs font-medium text-slate-200"
                  >
                    {m.replace(/_/g, " ")}
                  </span>
                ))}
              </div>
              <div className="pt-3 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
                <span>Demo this sector live</span>
                <Link href="/login" className="text-blue-300 font-semibold hover:text-white inline-flex items-center gap-1">
                  Launch Portal <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          </div>
        )}
      </section>
    </>
  );
}
