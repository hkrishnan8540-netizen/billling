import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getRequestClientMeta, requireTenantApi } from "@/lib/auth";
import { upgradeRequestSchema } from "@/lib/validation";
import { logAudit } from "@/lib/audit";

export async function GET() {
  const auth = await requireTenantApi("reports:view");
  if (auth.error) return auth.error;

  const [requests, availablePlans] = await Promise.all([
    prisma.subscriptionUpgradeRequest.findMany({
      where: { tenantId: auth.tenantId },
      include: { requestedPlan: { select: { id: true, name: true, code: true, monthlyPrice: true } } },
      orderBy: { createdAt: "desc" },
    }),
    prisma.subscriptionPlan.findMany({
      where: { isActive: true, isPublic: true },
      orderBy: { monthlyPrice: "asc" },
    }),
  ]);

  return NextResponse.json({ requests, availablePlans });
}

export async function POST(req: NextRequest) {
  // Note: intentionally NOT gated by { write: true } on EXPIRED tenants so expired clients can still request renewals/upgrades!
  const auth = await requireTenantApi("settings:manage");
  if (auth.error) return auth.error;

  const body = await req.json();
  const parsed = upgradeRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid upgrade request" }, { status: 400 });
  }

  const d = parsed.data;
  const plan = await prisma.subscriptionPlan.findUnique({ where: { id: d.requestedPlanId } });
  if (!plan) {
    return NextResponse.json({ error: "Plan not found" }, { status: 404 });
  }

  const request = await prisma.subscriptionUpgradeRequest.create({
    data: {
      tenantId: auth.tenantId,
      requestedPlanId: plan.id,
      billingCycle: d.billingCycle,
      approveOverage: d.approveOverage,
      notes: d.notes ?? null,
    },
  });

  if (d.approveOverage) {
    await prisma.tenantSubscription.updateMany({
      where: { tenantId: auth.tenantId },
      data: { approvedOverage: true },
    });
  }

  const meta = await getRequestClientMeta();
  await logAudit({
    tenantId: auth.tenantId,
    actorId: auth.user.id,
    actorEmail: auth.user.email,
    actorRole: auth.user.role,
    action: "UPGRADE_REQUEST_SUBMITTED",
    entityType: "SubscriptionUpgradeRequest",
    entityId: request.id,
    summary: `Requested upgrade to ${plan.name} (${d.billingCycle})${d.approveOverage ? " + approved overage" : ""}`,
    ipAddress: meta.ipAddress,
  });

  return NextResponse.json({ request }, { status: 201 });
}
