import Link from "next/link";
import { Suspense } from "react";
import { ArrowRight, CheckCircle2, FileSpreadsheet, Gauge, Lock, ShieldCheck, Zap } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { InteractiveShowcase } from "@/components/landing/InteractiveShowcase";

async function PublicCatalog() {
  const [sectors, plans] = await Promise.all([
    prisma.businessSector.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }),
    prisma.subscriptionPlan.findMany({
      where: { isActive: true, isPublic: true },
      orderBy: { monthlyPrice: "asc" },
      take: 4,
    }),
  ]);

  const mappedSectors = sectors.map((s) => ({
    id: s.id,
    code: s.code,
    name: s.name,
    description: s.description,
    modules: Array.isArray(s.modulesJson) ? (s.modulesJson as string[]) : [],
  }));

  const mappedPlans = plans.map((p) => ({
    id: p.id,
    code: p.code,
    name: p.name,
    description: p.description,
    monthlyPrice: Number(p.monthlyPrice),
    quarterlyPrice: Number(p.quarterlyPrice ?? Number(p.monthlyPrice) * 3),
    halfYearlyPrice: Number(p.halfYearlyPrice ?? Number(p.monthlyPrice) * 6),
    yearlyPrice: Number(p.yearlyPrice),
    durationDays: p.durationDays,
    maxInvoicesPerMonth: p.maxInvoicesPerMonth,
    maxProducts: p.maxProducts,
    maxStorageMb: p.maxStorageMb,
    allowOverage: p.allowOverage,
    overageInvoicePrice: Number(p.overageInvoicePrice),
    overageProductPrice: Number(p.overageProductPrice),
    overageStorageMbPrice: Number(p.overageStorageMbPrice),
    advancedFeatures: p.advancedFeatures ?? [],
  }));

  return <InteractiveShowcase sectors={mappedSectors} plans={mappedPlans} />;
}

export default function HomePage() {
  return (
    <div className="min-h-screen flex flex-col bg-[#f5f7fb]">
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 flex items-center justify-center text-white shadow-sm">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <span className="text-lg font-bold tracking-tight text-slate-900">NexBill</span>
              <span className="ml-2 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200/80">
                Billing Cloud
              </span>
            </div>
          </div>
          <nav className="hidden md:flex items-center gap-6 text-xs font-semibold text-slate-600">
            <a href="#sectors" className="hover:text-slate-900 transition-colors">
              Industry Engines
            </a>
            <a href="#pricing" className="hover:text-slate-900 transition-colors">
              4 Usage-Based Plans
            </a>
            <a href="#estimator" className="hover:text-slate-900 transition-colors">
              Usage Estimator
            </a>
          </nav>
          <div className="flex items-center gap-3">
            <Link
              href="/login"
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 text-sm font-semibold shadow-sm transition-colors"
            >
              Portal Sign In <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        <section className="relative overflow-hidden bg-[#0b1120] text-white py-16 sm:py-22 border-b border-slate-800">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 right-0 w-[440px] h-[440px] rounded-full bg-blue-600/20 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-24 left-0 w-[420px] h-[420px] rounded-full bg-emerald-500/10 blur-3xl"
          />
          <div className="relative max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-7">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/15 border border-blue-400/30 text-blue-300 text-xs font-semibold mb-5">
                <Zap className="w-3.5 h-3.5" /> Usage-Based SaaS Billing • 4 Transparent Plans • 7 Sectors
              </div>
              <h1 className="text-3xl sm:text-5xl font-bold tracking-tight leading-[1.12]">
                Professional Billing Software Built to Scale With Your Usage
              </h1>
              <p className="mt-4 text-slate-300 text-base sm:text-lg max-w-2xl leading-relaxed">
                Issue GST-ready invoices, manage multi-branch inventory, and pay strictly for what you use across{" "}
                <strong className="text-white">4 clear usage-metered plans</strong>—with real-time invoice, SKU, and storage metering.
              </p>
              <div className="mt-7 flex flex-wrap items-center gap-3">
                <Link
                  href="/login"
                  className="inline-flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white px-6 py-3 text-sm font-semibold shadow-lg shadow-blue-900/40 transition-colors"
                >
                  Open Billing Portal <ArrowRight className="w-4 h-4" />
                </Link>
                <a
                  href="#pricing"
                  className="inline-flex items-center gap-2 rounded-xl bg-slate-800/90 hover:bg-slate-800 border border-slate-700 text-slate-200 px-5 py-3 text-sm font-semibold transition-colors"
                >
                  View 4 Usage Plans
                </a>
              </div>
              <div className="mt-8 grid grid-cols-3 gap-4 max-w-lg pt-6 border-t border-slate-800/80 text-xs">
                <div>
                  <div className="text-lg font-bold text-white tabular-nums">4 Tiers</div>
                  <div className="text-slate-400">Trial to Enterprise</div>
                </div>
                <div>
                  <div className="text-lg font-bold text-white tabular-nums">3 Meters</div>
                  <div className="text-slate-400">Invoices, SKUs, Storage</div>
                </div>
                <div>
                  <div className="text-lg font-bold text-white tabular-nums">100%</div>
                  <div className="text-slate-400">Branch &amp; Tenant Isolated</div>
                </div>
              </div>
            </div>

            {/* Live Billing & Usage Console Preview Card */}
            <div className="lg:col-span-5">
              <div className="rounded-2xl bg-slate-900/95 border border-slate-800 shadow-2xl overflow-hidden">
                <div className="px-5 py-3.5 bg-slate-950/80 border-b border-slate-800 flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
                    <Gauge className="w-4 h-4 text-blue-400" /> Live Usage-Based Billing Ledger
                  </div>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                    PAY-AS-YOU-GROW
                  </span>
                </div>
                <div className="p-5 space-y-4">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-3.5">
                      <div className="text-[11px] text-slate-400 font-medium">Active Cycle</div>
                      <div className="text-base font-bold text-white mt-0.5">Growth Plan</div>
                      <div className="text-[11px] text-blue-300 font-mono mt-0.5 tabular-nums">₹2,999.00 base</div>
                    </div>
                    <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-3.5">
                      <div className="text-[11px] text-slate-400 font-medium">Metered Estimate</div>
                      <div className="text-base font-bold text-emerald-400 mt-0.5 tabular-nums">₹3,149.00</div>
                      <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">+₹150.00 overage</div>
                    </div>
                  </div>

                  <div className="space-y-3 rounded-xl bg-slate-950/50 border border-slate-800/80 p-3.5">
                    <div>
                      <div className="flex justify-between text-[11px] mb-1">
                        <span className="text-slate-300 font-medium">Monthly Invoices</span>
                        <span className="font-mono text-slate-200 tabular-nums">5,150 / 5,000 (+150 @ ₹1.00)</span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
                        <div className="h-full bg-amber-400 rounded-full w-full" />
                      </div>
                    </div>
                    <div>
                      <div className="flex justify-between text-[11px] mb-1">
                        <span className="text-slate-300 font-medium">Products Catalog</span>
                        <span className="font-mono text-slate-200 tabular-nums">1,420 / 2,500</span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
                        <div className="h-full bg-blue-500 rounded-full w-[57%]" />
                      </div>
                    </div>
                    <div>
                      <div className="flex justify-between text-[11px] mb-1">
                        <span className="text-slate-300 font-medium">Storage Used</span>
                        <span className="font-mono text-slate-200 tabular-nums">640 MB / 2,048 MB</span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
                        <div className="h-full bg-emerald-500 rounded-full w-[31%]" />
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1">
                    <span className="flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> GST, KOT, Batch &amp; Serial POS
                    </span>
                    <span className="flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5 text-blue-400" /> RBAC + Audit Trail
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <Suspense
          fallback={
            <div className="max-w-7xl mx-auto px-6 py-14 text-center text-sm text-slate-500">
              Loading 4 usage-based plans &amp; industry catalog...
            </div>
          }
        >
          <PublicCatalog />
        </Suspense>
      </main>

      <footer className="border-t border-slate-200 bg-white py-6">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="w-4 h-4 text-blue-600" />
            <span className="font-semibold text-slate-700">NexBill Billing Cloud</span>
            <span>• Usage-Metered Multi-Sector Billing Software</span>
          </div>
          <span>4 Plans • GST / Thermal 80mm &amp; A4 • Branch-Isolated</span>
        </div>
      </footer>
    </div>
  );
}
