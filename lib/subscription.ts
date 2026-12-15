import { BillingCycle, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export type MeteredResource = "shops" | "branches" | "employees" | "invoices" | "products" | "storageMb";

export interface ResourceUsageMeter {
  resource: MeteredResource;
  label: string;
  used: number;
  limit: number; // -1 means Unlimited (client-configured)
  isUnlimited: boolean;
  overageCount: number;
  overageRate: number;
  overageCharge: number;
  percentUsed: number;
}

export interface TenantUsageSummary {
  tenantId: string;
  planId: string | null;
  planName: string;
  billingCycle: string;
  durationDays: number | null;
  subscriptionStatus: string;
  allowOverage: boolean;
  approvedOverage: boolean;
  baseAmount: number;
  estimatedOverageAmount: number;
  estimatedTotalAmount: number;
  advancedFeatures: string[];
  periodStart: Date | null;
  periodEnd: Date | null;
  daysRemaining: number | null;
  meters: Record<MeteredResource, ResourceUsageMeter>;
}

export function computeDurationPeriodEnd(
  startDate: Date,
  billingCycle: BillingCycle,
  customDurationDays?: number | null
): Date {
  const end = new Date(startDate);
  if (billingCycle === "CUSTOM" && customDurationDays && customDurationDays > 0) {
    end.setDate(end.getDate() + customDurationDays);
    return end;
  }
  switch (billingCycle) {
    case "QUARTERLY":
      end.setMonth(end.getMonth() + 3);
      return end;
    case "HALF_YEARLY":
      end.setMonth(end.getMonth() + 6);
      return end;
    case "YEARLY":
      end.setFullYear(end.getFullYear() + 1);
      return end;
    case "MONTHLY":
    default:
      if (customDurationDays && customDurationDays > 0) {
        end.setDate(end.getDate() + customDurationDays);
      } else {
        end.setMonth(end.getMonth() + 1);
      }
      return end;
  }
}

export function resolvePlanPriceForCycle(
  plan: {
    monthlyPrice: Prisma.Decimal | number;
    quarterlyPrice?: Prisma.Decimal | number | null;
    halfYearlyPrice?: Prisma.Decimal | number | null;
    yearlyPrice: Prisma.Decimal | number;
  },
  billingCycle: BillingCycle,
  customDurationDays?: number | null
): number {
  const monthly = Number(plan.monthlyPrice);
  switch (billingCycle) {
    case "QUARTERLY":
      return plan.quarterlyPrice != null ? Number(plan.quarterlyPrice) : Number((monthly * 3).toFixed(2));
    case "HALF_YEARLY":
      return plan.halfYearlyPrice != null ? Number(plan.halfYearlyPrice) : Number((monthly * 6).toFixed(2));
    case "YEARLY":
      return Number(plan.yearlyPrice);
    case "CUSTOM":
      if (customDurationDays && customDurationDays > 0) {
        return Number(((monthly / 30) * customDurationDays).toFixed(2));
      }
      return monthly;
    case "MONTHLY":
    default:
      return monthly;
  }
}

export async function getTenantUsageSummary(tenantId: string): Promise<TenantUsageSummary> {
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const nextMonthStart = new Date(now.getFullYear(), now.getMonth() + 1, 1);

  const [tenant, subscription, shopCount, branchCount, employeeCount, productCount, monthlyInvoiceCount] =
    await Promise.all([
      prisma.tenant.findUnique({
        where: { id: tenantId },
        select: { id: true, storageUsedMb: true, maxShops: true, maxBranches: true, maxEmployees: true },
      }),
      prisma.tenantSubscription.findUnique({
        where: { tenantId },
        include: { plan: true },
      }),
      prisma.shop.count({ where: { tenantId, isActive: true } }),
      prisma.branch.count({ where: { tenantId, isActive: true } }),
      prisma.user.count({ where: { tenantId, isActive: true, role: { not: "CLIENT_OWNER" } } }),
      prisma.product.count({ where: { tenantId, isActive: true } }),
      prisma.invoice.count({
        where: {
          tenantId,
          createdAt: { gte: monthStart, lt: nextMonthStart },
          status: { notIn: ["CANCELLED", "QUOTATION"] },
        },
      }),
    ]);

  const plan = subscription?.plan;
  const allowOverage = subscription?.allowOverageOverride ?? plan?.allowOverage ?? false;
  const approvedOverage = subscription?.approvedOverage ?? false;

  // Shops, branches, and employees are strictly Client-based (never tied to SubscriptionPlan).
  const limits = {
    shops: tenant?.maxShops ?? -1,
    branches: tenant?.maxBranches ?? -1,
    employees: tenant?.maxEmployees ?? -1,
    invoices: subscription?.customMaxInvoices ?? plan?.maxInvoicesPerMonth ?? 100,
    products: subscription?.customMaxProducts ?? plan?.maxProducts ?? 100,
    storageMb: subscription?.customMaxStorageMb ?? plan?.maxStorageMb ?? 256,
  };

  const rates = {
    shops: 0,
    branches: 0,
    employees: 0,
    invoices: Number(plan?.overageInvoicePrice ?? 0),
    products: Number(plan?.overageProductPrice ?? 0),
    storageMb: Number(plan?.overageStorageMbPrice ?? 0),
  };

  const usedValues = {
    shops: shopCount,
    branches: branchCount,
    employees: employeeCount,
    invoices: monthlyInvoiceCount,
    products: productCount,
    storageMb: Number(tenant?.storageUsedMb ?? 0),
  };

  const buildMeter = (resource: MeteredResource, label: string): ResourceUsageMeter => {
    const used = usedValues[resource];
    const limit = limits[resource];
    const isUnlimited = limit < 0;
    const isClientOrgQuota = resource === "shops" || resource === "branches" || resource === "employees";
    const overageCount = isUnlimited ? 0 : Math.max(0, used - limit);
    const overageRate = rates[resource];
    const overageCharge =
      !isClientOrgQuota && !isUnlimited && allowOverage ? Number((overageCount * overageRate).toFixed(2)) : 0;
    const percentUsed = isUnlimited
      ? 0
      : limit > 0
        ? Math.min(100, Math.round((used / limit) * 100))
        : 100;
    return { resource, label, used, limit, isUnlimited, overageCount, overageRate, overageCharge, percentUsed };
  };

  const meters: Record<MeteredResource, ResourceUsageMeter> = {
    shops: buildMeter("shops", "Shops"),
    branches: buildMeter("branches", "Branches"),
    employees: buildMeter("employees", "Employees"),
    invoices: buildMeter("invoices", "Monthly Invoices"),
    products: buildMeter("products", "Products"),
    storageMb: buildMeter("storageMb", "Storage (MB)"),
  };

  const baseAmount = Number(subscription?.baseAmount ?? 0);
  const estimatedOverageAmount = Number(
    Object.values(meters)
      .reduce((sum, m) => sum + m.overageCharge, 0)
      .toFixed(2)
  );

  const daysRemaining = subscription?.currentPeriodEnd
    ? Math.max(0, Math.ceil((subscription.currentPeriodEnd.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)))
    : null;

  return {
    tenantId,
    planId: plan?.id ?? null,
    planName: plan?.name ?? "No Active Plan",
    billingCycle: subscription?.billingCycle ?? "MONTHLY",
    durationDays: subscription?.durationDays ?? plan?.durationDays ?? 30,
    subscriptionStatus: subscription?.status ?? "SUSPENDED",
    allowOverage,
    approvedOverage,
    baseAmount,
    estimatedOverageAmount,
    estimatedTotalAmount: Number((baseAmount + estimatedOverageAmount).toFixed(2)),
    advancedFeatures: plan?.advancedFeatures ?? [],
    periodStart: subscription?.currentPeriodStart ?? null,
    periodEnd: subscription?.currentPeriodEnd ?? null,
    daysRemaining,
    meters,
  };
}

export async function enforceSubscriptionLimit(
  tenantId: string,
  resource: MeteredResource,
  incrementBy = 1
): Promise<{ allowed: true; isOverage: boolean; overageRate: number } | { allowed: false; reason: string }> {
  const summary = await getTenantUsageSummary(tenantId);

  if (
    summary.subscriptionStatus === "SUSPENDED" ||
    summary.subscriptionStatus === "CANCELLED" ||
    summary.subscriptionStatus === "EXPIRED"
  ) {
    return {
      allowed: false,
      reason: `Subscription is ${summary.subscriptionStatus.toLowerCase()}. Renew or upgrade your plan to continue creating records.`,
    };
  }

  const meter = summary.meters[resource];
  if (meter.isUnlimited) {
    return { allowed: true, isOverage: false, overageRate: 0 };
  }

  const projected = meter.used + incrementBy;

  if (projected <= meter.limit) {
    return { allowed: true, isOverage: false, overageRate: meter.overageRate };
  }

  const isClientOrgQuota = resource === "shops" || resource === "branches" || resource === "employees";
  if (isClientOrgQuota) {
    return {
      allowed: false,
      reason: `Client quota reached for ${meter.label} (${meter.used}/${meter.limit} allowed). Ask your platform administrator to raise client limits.`,
    };
  }

  if (summary.allowOverage && summary.approvedOverage) {
    return { allowed: true, isOverage: true, overageRate: meter.overageRate };
  }

  if (summary.allowOverage && !summary.approvedOverage) {
    return {
      allowed: false,
      reason: `Quota reached for ${meter.label} (${meter.used}/${meter.limit}). Approve pay-as-you-go overage or request a higher quota.`,
    };
  }

  return {
    allowed: false,
    reason: `Subscription quota reached for ${meter.label} (${meter.used}/${meter.limit} used). Upgrade your subscription plan to continue.`,
  };
}

export async function recordUsageEvent(
  tenantId: string,
  resource: MeteredResource,
  quantity: number,
  idempotencyKey: string,
  metadata?: Record<string, unknown>
): Promise<void> {
  try {
    await prisma.usageEvent.upsert({
      where: { idempotencyKey },
      update: {},
      create: {
        tenantId,
        resource,
        quantity,
        idempotencyKey,
        metadataJson: (metadata ?? {}) as Prisma.InputJsonValue,
      },
    });
  } catch (err) {
    console.error("Failed to record idempotent usage event:", err);
  }
}

export async function hasAdvancedFeature(tenantId: string, featureCode: string): Promise<boolean> {
  const summary = await getTenantUsageSummary(tenantId);
  return summary.advancedFeatures.includes(featureCode);
}
