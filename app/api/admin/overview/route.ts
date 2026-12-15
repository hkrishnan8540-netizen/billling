import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSuperAdminApi } from "@/lib/auth";
import { getTenantUsageSummary } from "@/lib/subscription";

export async function GET() {
  const auth = await requireSuperAdminApi();
  if (auth.error) return auth.error;

  const [
    totalClients,
    activeClients,
    trialClients,
    suspendedClients,
    totalSectors,
    totalPlans,
    totalInvoices,
    totalShops,
    totalBranches,
    billingRecords,
    clients,
    recentLogs,
    sectors,
  ] = await Promise.all([
    prisma.tenant.count(),
    prisma.tenant.count({ where: { status: "ACTIVE" } }),
    prisma.tenant.count({ where: { status: "TRIAL" } }),
    prisma.tenant.count({ where: { status: "SUSPENDED" } }),
    prisma.businessSector.count({ where: { isActive: true } }),
    prisma.subscriptionPlan.count({ where: { isActive: true } }),
    prisma.invoice.count(),
    prisma.shop.count(),
    prisma.branch.count(),
    prisma.subscriptionBillingRecord.findMany({
      where: { status: "PAID" },
      select: { baseCharge: true, overageCharge: true, totalAmount: true },
    }),
    prisma.tenant.findMany({
      include: {
        primarySector: true,
        subscription: { include: { plan: true } },
        _count: { select: { shops: true, branches: true, users: true, invoices: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 10,
    }),
    prisma.auditLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 10,
    }),
    prisma.businessSector.findMany({
      include: { _count: { select: { primaryTenants: true, shops: true } } },
      orderBy: { name: "asc" },
    }),
  ]);

  const mrr = clients.reduce((sum, c) => {
    if (c.status !== "ACTIVE" && c.status !== "TRIAL") return sum;
    const sub = c.subscription;
    if (!sub) return sum;
    const amt = Number(sub.baseAmount);
    const divisor =
      sub.billingCycle === "YEARLY"
        ? 12
        : sub.billingCycle === "HALF_YEARLY"
          ? 6
          : sub.billingCycle === "QUARTERLY"
            ? 3
            : 1;
    return sum + amt / divisor;
  }, 0);

  const collectedRevenue = billingRecords.reduce((sum, r) => sum + Number(r.totalAmount), 0);
  const collectedOverage = billingRecords.reduce((sum, r) => sum + Number(r.overageCharge), 0);

  const clientSummaries = await Promise.all(
    clients.map(async (c) => {
      const usage = await getTenantUsageSummary(c.id);
      return {
        id: c.id,
        name: c.name,
        slug: c.slug,
        status: c.status,
        primarySector: c.primarySector.name,
        planName: usage.planName,
        estimatedTotal: usage.estimatedTotalAmount,
        estimatedOverage: usage.estimatedOverageAmount,
        shops: c._count.shops,
        branches: c._count.branches,
        employees: c._count.users,
        invoices: c._count.invoices,
        invoiceQuotaPct: usage.meters.invoices.percentUsed,
      };
    })
  );

  return NextResponse.json({
    kpis: {
      totalClients,
      activeClients,
      trialClients,
      suspendedClients,
      totalSectors,
      totalPlans,
      totalShops,
      totalBranches,
      totalInvoices,
      mrr: Number(mrr.toFixed(2)),
      collectedRevenue: Number(collectedRevenue.toFixed(2)),
      collectedOverage: Number(collectedOverage.toFixed(2)),
    },
    sectorBreakdown: sectors.map((s) => ({
      id: s.id,
      code: s.code,
      name: s.name,
      clients: s._count.primaryTenants,
      shops: s._count.shops,
    })),
    clientSummaries,
    recentLogs,
  });
}
