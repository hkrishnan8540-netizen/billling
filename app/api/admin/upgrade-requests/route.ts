import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { SubscriptionStatus, TenantStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getRequestClientMeta, requireSuperAdminApi } from "@/lib/auth";
import { computeDurationPeriodEnd, resolvePlanPriceForCycle } from "@/lib/subscription";
import { logAudit } from "@/lib/audit";

const resolveSchema = z.object({
  requestId: z.string().min(1),
  decision: z.enum(["APPROVE", "REJECT"]),
});

export async function GET() {
  const auth = await requireSuperAdminApi();
  if (auth.error) return auth.error;

  const requests = await prisma.subscriptionUpgradeRequest.findMany({
    where: { status: "PENDING" },
    include: {
      tenant: { select: { id: true, name: true, slug: true, currency: true } },
      requestedPlan: { select: { id: true, name: true, code: true, monthlyPrice: true, yearlyPrice: true, allowOverage: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({ requests });
}

export async function POST(req: NextRequest) {
  const auth = await requireSuperAdminApi();
  if (auth.error) return auth.error;

  const body = await req.json();
  const parsed = resolveSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid upgrade resolution request" }, { status: 400 });
  }

  const { requestId, decision } = parsed.data;
  const upgradeReq = await prisma.subscriptionUpgradeRequest.findUnique({
    where: { id: requestId },
    include: { tenant: true, requestedPlan: true },
  });

  if (!upgradeReq || upgradeReq.status !== "PENDING") {
    return NextResponse.json({ error: "Pending upgrade request not found" }, { status: 404 });
  }

  const now = new Date();
  const meta = await getRequestClientMeta();

  if (decision === "REJECT") {
    await prisma.subscriptionUpgradeRequest.update({
      where: { id: requestId },
      data: { status: "REJECTED", resolvedAt: now },
    });
    await logAudit({
      tenantId: upgradeReq.tenantId,
      actorId: auth.user.id,
      actorEmail: auth.user.email,
      actorRole: auth.user.role,
      action: "UPGRADE_REQUEST_REJECTED",
      entityType: "SubscriptionUpgradeRequest",
      entityId: requestId,
      summary: `Rejected upgrade request for ${upgradeReq.tenant.name}`,
      ipAddress: meta.ipAddress,
    });
    return NextResponse.json({ ok: true, status: "REJECTED" });
  }

  const periodEnd = computeDurationPeriodEnd(now, upgradeReq.billingCycle, upgradeReq.requestedPlan.durationDays);
  const baseAmount = resolvePlanPriceForCycle(upgradeReq.requestedPlan, upgradeReq.billingCycle);

  await prisma.$transaction(async (tx) => {
    await tx.tenantSubscription.updateMany({
      where: { tenantId: upgradeReq.tenantId },
      data: {
        planId: upgradeReq.requestedPlanId,
        billingCycle: upgradeReq.billingCycle,
        status:
          upgradeReq.requestedPlan.code === "TRIAL"
            ? SubscriptionStatus.TRIAL
            : SubscriptionStatus.ACTIVE,
        currentPeriodStart: now,
        currentPeriodEnd: periodEnd,
        baseAmount,
        approvedOverage: upgradeReq.approveOverage || upgradeReq.requestedPlan.allowOverage,
        planVersion: { increment: 1 },
      },
    });
    await tx.tenant.update({
      where: { id: upgradeReq.tenantId },
      data: {
        status:
          upgradeReq.requestedPlan.code === "TRIAL"
            ? TenantStatus.TRIAL
            : TenantStatus.ACTIVE,
      },
    });
    await tx.subscriptionUpgradeRequest.update({
      where: { id: requestId },
      data: { status: "APPROVED", resolvedAt: now },
    });
  });

  await logAudit({
    tenantId: upgradeReq.tenantId,
    actorId: auth.user.id,
    actorEmail: auth.user.email,
    actorRole: auth.user.role,
    action: "UPGRADE_REQUEST_APPROVED",
    entityType: "SubscriptionUpgradeRequest",
    entityId: requestId,
    summary: `Approved upgrade of ${upgradeReq.tenant.name} to ${upgradeReq.requestedPlan.name}`,
    ipAddress: meta.ipAddress,
  });

  return NextResponse.json({ ok: true, status: "APPROVED" });
}
