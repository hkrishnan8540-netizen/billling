import { NextRequest, NextResponse } from "next/server";
import { BillingRecordStatus, Prisma, SubscriptionStatus, TenantStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getRequestClientMeta, requireSuperAdminApi } from "@/lib/auth";
import { manageSubscriptionSchema } from "@/lib/validation";
import { computeDurationPeriodEnd, getTenantUsageSummary, resolvePlanPriceForCycle } from "@/lib/subscription";
import { logAudit } from "@/lib/audit";

export async function POST(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = await requireSuperAdminApi();
  if (auth.error) return auth.error;

  const { id: tenantId } = await context.params;
  const body = await req.json();
  const parsed = manageSubscriptionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid subscription action" },
      { status: 400 }
    );
  }

  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    include: { subscription: { include: { plan: true } } },
  });

  if (!tenant || !tenant.subscription) {
    return NextResponse.json({ error: "Client or subscription not found" }, { status: 404 });
  }

  const data = parsed.data;
  const sub = tenant.subscription;
  const meta = await getRequestClientMeta();
  const now = new Date();

  if (data.action === "CHANGE_PLAN") {
    if (!data.planId) {
      return NextResponse.json({ error: "planId is required for CHANGE_PLAN" }, { status: 400 });
    }
    const newPlan = await prisma.subscriptionPlan.findUnique({ where: { id: data.planId } });
    if (!newPlan) {
      return NextResponse.json({ error: "Target plan not found" }, { status: 404 });
    }
    const cycle = data.billingCycle ?? sub.billingCycle;
    const effectiveDays = data.durationDays !== undefined ? data.durationDays : newPlan.durationDays;
    const baseAmount = resolvePlanPriceForCycle(newPlan, cycle, effectiveDays);
    const periodEnd = computeDurationPeriodEnd(now, cycle, effectiveDays);

    const updated = await prisma.$transaction(async (tx) => {
      const updatedSub = await tx.tenantSubscription.update({
        where: { id: sub.id },
        data: {
          planId: newPlan.id,
          billingCycle: cycle,
          durationDays: data.durationDays !== undefined ? data.durationDays : sub.durationDays,
          status: newPlan.code === "TRIAL" ? SubscriptionStatus.TRIAL : SubscriptionStatus.ACTIVE,
          currentPeriodStart: now,
          currentPeriodEnd: periodEnd,
          planVersion: { increment: 1 },
          approvedOverage: data.approvedOverage ?? newPlan.allowOverage,
          planSnapshotJson: {
            code: newPlan.code,
            name: newPlan.name,
            monthlyPrice: Number(newPlan.monthlyPrice),
            yearlyPrice: Number(newPlan.yearlyPrice),
          },
          baseAmount,
          notes: data.notes ?? sub.notes,
        },
        include: { plan: true },
      });
      await tx.tenant.update({
        where: { id: tenantId },
        data: { status: newPlan.code === "TRIAL" ? TenantStatus.TRIAL : TenantStatus.ACTIVE },
      });
      await tx.subscriptionUpgradeRequest.updateMany({
        where: { tenantId, status: "PENDING" },
        data: { status: "APPROVED", resolvedAt: now },
      });
      return updatedSub;
    });

    await logAudit({
      tenantId,
      actorId: auth.user.id,
      actorEmail: auth.user.email,
      actorRole: auth.user.role,
      action: "SUBSCRIPTION_PLAN_CHANGED",
      entityType: "TenantSubscription",
      entityId: sub.id,
      summary: `Changed ${tenant.name} plan to ${newPlan.name} (${cycle})`,
      ipAddress: meta.ipAddress,
    });

    return NextResponse.json({ subscription: updated });
  }

  if (data.action === "RENEW") {
    const cycle = data.billingCycle ?? sub.billingCycle;
    const effectiveDays = data.durationDays !== undefined ? data.durationDays : sub.durationDays;
    const baseAmount = resolvePlanPriceForCycle(sub.plan, cycle, effectiveDays);
    const usage = await getTenantUsageSummary(tenantId);
    const overageCharge = usage.estimatedOverageAmount;
    const anchor = new Date(Math.max(now.getTime(), sub.currentPeriodEnd.getTime()));
    const nextEnd = computeDurationPeriodEnd(anchor, cycle, effectiveDays);

    const updated = await prisma.$transaction(async (tx) => {
      const updatedSub = await tx.tenantSubscription.update({
        where: { id: sub.id },
        data: {
          billingCycle: cycle,
          status: SubscriptionStatus.ACTIVE,
          currentPeriodStart: now,
          currentPeriodEnd: nextEnd,
          baseAmount,
          overageAmount: overageCharge,
        },
        include: { plan: true },
      });
      await tx.tenant.update({ where: { id: tenantId }, data: { status: TenantStatus.ACTIVE } });
      await tx.subscriptionBillingRecord.create({
        data: {
          tenantId,
          subscriptionId: sub.id,
          periodStart: now,
          periodEnd: nextEnd,
          baseCharge: baseAmount,
          overageCharge,
          totalAmount: Number(baseAmount) + overageCharge,
          status: BillingRecordStatus.PAID,
          paidAt: now,
          reference: `REN-${Date.now().toString(36).toUpperCase()}`,
          usageSnapshotJson: usage.meters as unknown as Prisma.InputJsonValue,
        },
      });
      return updatedSub;
    });

    await logAudit({
      tenantId,
      actorId: auth.user.id,
      actorEmail: auth.user.email,
      actorRole: auth.user.role,
      action: "SUBSCRIPTION_RENEWED",
      entityType: "TenantSubscription",
      entityId: sub.id,
      summary: `Renewed ${tenant.name} subscription (Total: ${Number(baseAmount) + overageCharge})`,
      ipAddress: meta.ipAddress,
    });

    return NextResponse.json({ subscription: updated });
  }

  if (data.action === "EXTEND") {
    const days = data.extendDays ?? 14;
    const nextEnd = new Date(Math.max(now.getTime(), sub.currentPeriodEnd.getTime()));
    nextEnd.setDate(nextEnd.getDate() + days);

    const updated = await prisma.$transaction(async (tx) => {
      const s = await tx.tenantSubscription.update({
        where: { id: sub.id },
        data: {
          status: SubscriptionStatus.ACTIVE,
          currentPeriodEnd: nextEnd,
          notes: data.notes ?? `Extended by ${days} days`,
        },
      });
      await tx.tenant.update({ where: { id: tenantId }, data: { status: TenantStatus.ACTIVE } });
      return s;
    });

    await logAudit({
      tenantId,
      actorId: auth.user.id,
      actorEmail: auth.user.email,
      actorRole: auth.user.role,
      action: "SUBSCRIPTION_EXTENDED",
      entityType: "TenantSubscription",
      entityId: sub.id,
      summary: `Extended ${tenant.name} subscription by ${days} days`,
      ipAddress: meta.ipAddress,
    });

    return NextResponse.json({ subscription: updated });
  }

  if (data.action === "EXPIRE") {
    const updated = await prisma.$transaction(async (tx) => {
      const s = await tx.tenantSubscription.update({
        where: { id: sub.id },
        data: { status: SubscriptionStatus.EXPIRED, notes: data.notes ?? sub.notes },
      });
      await tx.tenant.update({ where: { id: tenantId }, data: { status: TenantStatus.EXPIRED } });
      return s;
    });

    await logAudit({
      tenantId,
      actorId: auth.user.id,
      actorEmail: auth.user.email,
      actorRole: auth.user.role,
      action: "SUBSCRIPTION_EXPIRED",
      entityType: "TenantSubscription",
      entityId: sub.id,
      summary: `Marked ${tenant.name} subscription EXPIRED (read-only mode enforced)`,
      ipAddress: meta.ipAddress,
    });

    return NextResponse.json({ subscription: updated });
  }

  if (data.action === "SUSPEND") {
    const updated = await prisma.$transaction(async (tx) => {
      const s = await tx.tenantSubscription.update({
        where: { id: sub.id },
        data: { status: SubscriptionStatus.SUSPENDED, notes: data.notes ?? sub.notes },
      });
      await tx.tenant.update({ where: { id: tenantId }, data: { status: TenantStatus.SUSPENDED } });
      await tx.session.deleteMany({ where: { user: { tenantId } } });
      return s;
    });

    await logAudit({
      tenantId,
      actorId: auth.user.id,
      actorEmail: auth.user.email,
      actorRole: auth.user.role,
      action: "SUBSCRIPTION_SUSPENDED",
      entityType: "TenantSubscription",
      entityId: sub.id,
      summary: `Suspended subscription & revoked active sessions for ${tenant.name}`,
      ipAddress: meta.ipAddress,
    });

    return NextResponse.json({ subscription: updated });
  }

  if (data.action === "ACTIVATE") {
    const updated = await prisma.$transaction(async (tx) => {
      const s = await tx.tenantSubscription.update({
        where: { id: sub.id },
        data: { status: SubscriptionStatus.ACTIVE, notes: data.notes ?? sub.notes },
      });
      await tx.tenant.update({ where: { id: tenantId }, data: { status: TenantStatus.ACTIVE } });
      return s;
    });

    await logAudit({
      tenantId,
      actorId: auth.user.id,
      actorEmail: auth.user.email,
      actorRole: auth.user.role,
      action: "SUBSCRIPTION_ACTIVATED",
      entityType: "TenantSubscription",
      entityId: sub.id,
      summary: `Activated subscription for ${tenant.name}`,
      ipAddress: meta.ipAddress,
    });

    return NextResponse.json({ subscription: updated });
  }

  if (data.action === "UPDATE_LIMITS") {
    const updated = await prisma.tenantSubscription.update({
      where: { id: sub.id },
      data: {
        durationDays: data.durationDays !== undefined ? data.durationDays : sub.durationDays,
        customMaxInvoices: data.customMaxInvoices !== undefined ? data.customMaxInvoices : sub.customMaxInvoices,
        customMaxProducts: data.customMaxProducts !== undefined ? data.customMaxProducts : sub.customMaxProducts,
        customMaxStorageMb: data.customMaxStorageMb !== undefined ? data.customMaxStorageMb : sub.customMaxStorageMb,
        allowOverageOverride:
          data.allowOverageOverride !== undefined ? data.allowOverageOverride : sub.allowOverageOverride,
        approvedOverage: data.approvedOverage !== undefined ? data.approvedOverage : sub.approvedOverage,
        notes: data.notes ?? sub.notes,
      },
      include: { plan: true },
    });

    await logAudit({
      tenantId,
      actorId: auth.user.id,
      actorEmail: auth.user.email,
      actorRole: auth.user.role,
      action: "SUBSCRIPTION_LIMITS_UPDATED",
      entityType: "TenantSubscription",
      entityId: sub.id,
      summary: `Updated custom usage overrides for ${tenant.name}`,
      metadata: parsed.data,
      ipAddress: meta.ipAddress,
    });

    return NextResponse.json({ subscription: updated });
  }

  // GENERATE_BILL
  const usage = await getTenantUsageSummary(tenantId);
  const record = await prisma.subscriptionBillingRecord.create({
    data: {
      tenantId,
      subscriptionId: sub.id,
      periodStart: sub.currentPeriodStart,
      periodEnd: sub.currentPeriodEnd,
      baseCharge: usage.baseAmount,
      overageCharge: usage.estimatedOverageAmount,
      totalAmount: usage.estimatedTotalAmount,
      status: BillingRecordStatus.PENDING,
      reference: `BILL-${Date.now().toString(36).toUpperCase()}`,
      usageSnapshotJson: usage.meters as unknown as Prisma.InputJsonValue,
    },
  });

  await logAudit({
    tenantId,
    actorId: auth.user.id,
    actorEmail: auth.user.email,
    actorRole: auth.user.role,
    action: "SUBSCRIPTION_BILL_GENERATED",
    entityType: "SubscriptionBillingRecord",
    entityId: record.id,
    summary: `Generated usage bill of ${usage.estimatedTotalAmount} (overage ${usage.estimatedOverageAmount}) for ${tenant.name}`,
    ipAddress: meta.ipAddress,
  });

  return NextResponse.json({ billingRecord: record });
}
