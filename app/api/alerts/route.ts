import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAllowedBranchIds, requireApiAuth } from "@/lib/auth";
import { getTenantUsageSummary } from "@/lib/subscription";

export async function GET() {
  const auth = await requireApiAuth();
  if (auth.error) return auth.error;

  const user = auth.user;

  if (user.role === "SUPER_ADMIN" && !user.isImpersonating) {
    const [pendingUpgrades, suspendedTenants, expiredTenants] = await Promise.all([
      prisma.subscriptionUpgradeRequest.count({ where: { status: "PENDING" } }),
      prisma.tenant.count({ where: { status: "SUSPENDED" } }),
      prisma.tenant.count({ where: { status: "EXPIRED" } }),
    ]);

    const alerts: Array<{ id: string; title: string; detail: string; href: string; tone: "amber" | "rose" | "indigo" }> = [];
    if (pendingUpgrades > 0) {
      alerts.push({
        id: "upgrades",
        title: `${pendingUpgrades} Pending Upgrade Request${pendingUpgrades > 1 ? "s" : ""}`,
        detail: "Client organizations requested plan changes or renewals.",
        href: "/admin/clients",
        tone: "indigo",
      });
    }
    if (expiredTenants > 0) {
      alerts.push({
        id: "expired",
        title: `${expiredTenants} Expired Client${expiredTenants > 1 ? "s" : ""}`,
        detail: "Currently in read-only mode awaiting renewal.",
        href: "/admin/clients",
        tone: "amber",
      });
    }
    if (suspendedTenants > 0) {
      alerts.push({
        id: "suspended",
        title: `${suspendedTenants} Suspended Client${suspendedTenants > 1 ? "s" : ""}`,
        detail: "Access blocked until reactivated.",
        href: "/admin/clients",
        tone: "rose",
      });
    }
    return NextResponse.json({ alerts });
  }

  if (!user.tenantId) return NextResponse.json({ alerts: [] });

  const allowedBranchIds = getAllowedBranchIds(user);
  const branchFilter = allowedBranchIds ? { branchId: { in: allowedBranchIds } } : {};
  const thirtyDays = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

  const [inventoryItems, pendingKot, pendingQuotes, usage] = await Promise.all([
    prisma.inventoryItem.findMany({
      where: { tenantId: user.tenantId, ...branchFilter },
      include: { product: { select: { lowStockThreshold: true } } },
    }),
    prisma.invoice.count({
      where: {
        tenantId: user.tenantId,
        ...branchFilter,
        sectorCode: "RESTAURANT",
        kotStatus: { in: ["PENDING", "PREPARING"] },
        status: { notIn: ["CANCELLED", "REFUNDED"] },
      },
    }),
    prisma.invoice.count({
      where: { tenantId: user.tenantId, ...branchFilter, status: "QUOTATION" },
    }),
    getTenantUsageSummary(user.tenantId),
  ]);

  const lowStockCount = inventoryItems.filter((i) => Number(i.quantity) <= i.product.lowStockThreshold).length;
  const expiringCount = inventoryItems.filter((i) => i.expiryDate && i.expiryDate <= thirtyDays).length;

  const alerts: Array<{ id: string; title: string; detail: string; href: string; tone: "amber" | "rose" | "indigo" }> = [];
  if (lowStockCount > 0) {
    alerts.push({
      id: "low-stock",
      title: `${lowStockCount} Low Stock SKU${lowStockCount > 1 ? "s" : ""}`,
      detail: "Items at or below reorder threshold.",
      href: "/app/inventory",
      tone: "amber",
    });
  }
  if (expiringCount > 0) {
    alerts.push({
      id: "expiring",
      title: `${expiringCount} Expiring Batch${expiringCount > 1 ? "es" : ""} (30d)`,
      detail: "Review near-expiry pharmacy/perishable stock.",
      href: "/app/inventory",
      tone: "rose",
    });
  }
  if (pendingKot > 0) {
    alerts.push({
      id: "kot",
      title: `${pendingKot} Active Kitchen Order${pendingKot > 1 ? "s" : ""}`,
      detail: "Pending or preparing KOT tickets.",
      href: "/app/billing",
      tone: "indigo",
    });
  }
  if (pendingQuotes > 0) {
    alerts.push({
      id: "quotes",
      title: `${pendingQuotes} Open Quotation${pendingQuotes > 1 ? "s" : ""}`,
      detail: "Ready to convert into finalized invoices.",
      href: "/app/billing",
      tone: "indigo",
    });
  }
  if (usage.daysRemaining !== null && usage.daysRemaining <= 7) {
    alerts.push({
      id: "renewal",
      title: `Plan Renewal in ${usage.daysRemaining}d`,
      detail: `${usage.planName} current cycle ends soon.`,
      href: "/app/subscription",
      tone: "amber",
    });
  }

  return NextResponse.json({ alerts });
}
