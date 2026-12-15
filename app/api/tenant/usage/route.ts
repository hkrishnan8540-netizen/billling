import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getRequestClientMeta, requireTenantApi } from "@/lib/auth";
import { getTenantUsageSummary } from "@/lib/subscription";
import { logAudit } from "@/lib/audit";

const toggleOverageSchema = z.object({
  approvedOverage: z.boolean(),
});

export async function GET() {
  const auth = await requireTenantApi("reports:view");
  if (auth.error) return auth.error;

  const [usage, billingRecords, subscription, usageEvents, availablePlans] = await Promise.all([
    getTenantUsageSummary(auth.tenantId),
    prisma.subscriptionBillingRecord.findMany({
      where: { tenantId: auth.tenantId },
      orderBy: { createdAt: "desc" },
      take: 12,
    }),
    prisma.tenantSubscription.findUnique({
      where: { tenantId: auth.tenantId },
      include: { plan: true },
    }),
    prisma.usageEvent.findMany({
      where: { tenantId: auth.tenantId },
      orderBy: { createdAt: "desc" },
      take: 20,
    }),
    prisma.subscriptionPlan.findMany({
      where: { isActive: true, isPublic: true },
      orderBy: { monthlyPrice: "asc" },
    }),
  ]);

  return NextResponse.json({
    usage,
    billingRecords,
    subscription,
    usageEvents,
    availablePlans,
  });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireTenantApi("settings:manage");
  if (auth.error) return auth.error;

  const body = await req.json();
  const parsed = toggleOverageSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid overage preference" }, { status: 400 });
  }

  const sub = await prisma.tenantSubscription.findUnique({
    where: { tenantId: auth.tenantId },
    include: { plan: true },
  });
  if (!sub) {
    return NextResponse.json({ error: "Active subscription not found" }, { status: 404 });
  }

  const effectiveAllowOverage = sub.allowOverageOverride ?? sub.plan.allowOverage;
  if (!effectiveAllowOverage && parsed.data.approvedOverage) {
    return NextResponse.json(
      { error: `The ${sub.plan.name} plan enforces a hard quota cap. Upgrade to Starter, Growth, or Enterprise for pay-as-you-go overage.` },
      { status: 400 }
    );
  }

  const updated = await prisma.tenantSubscription.update({
    where: { id: sub.id },
    data: { approvedOverage: parsed.data.approvedOverage },
  });

  const meta = await getRequestClientMeta();
  await logAudit({
    tenantId: auth.tenantId,
    actorId: auth.user.id,
    actorEmail: auth.user.email,
    actorRole: auth.user.role,
    action: "OVERAGE_PREFERENCE_UPDATED",
    entityType: "TenantSubscription",
    entityId: sub.id,
    summary: `${parsed.data.approvedOverage ? "Enabled" : "Disabled"} pay-as-you-go overage billing`,
    ipAddress: meta.ipAddress,
  });

  const usage = await getTenantUsageSummary(auth.tenantId);
  return NextResponse.json({ subscription: updated, usage });
}
