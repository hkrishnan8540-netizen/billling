import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getRequestClientMeta, requireSuperAdminApi } from "@/lib/auth";
import { subscriptionPlanSchema } from "@/lib/validation";
import { logAudit } from "@/lib/audit";

export async function GET() {
  const auth = await requireSuperAdminApi();
  if (auth.error) return auth.error;

  const plans = await prisma.subscriptionPlan.findMany({
    include: { _count: { select: { subscriptions: true } } },
    orderBy: { monthlyPrice: "asc" },
  });

  return NextResponse.json({ plans });
}

export async function POST(req: NextRequest) {
  const auth = await requireSuperAdminApi();
  if (auth.error) return auth.error;

  const body = await req.json();
  const parsed = subscriptionPlanSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid plan payload" }, { status: 400 });
  }

  const data = parsed.data;
  const existing = await prisma.subscriptionPlan.findUnique({ where: { code: data.code } });
  if (existing) {
    return NextResponse.json({ error: `Plan code ${data.code} already exists` }, { status: 409 });
  }

  const plan = await prisma.subscriptionPlan.create({ data });

  const meta = await getRequestClientMeta();
  await logAudit({
    actorId: auth.user.id,
    actorEmail: auth.user.email,
    actorRole: auth.user.role,
    action: "PLAN_CREATED",
    entityType: "SubscriptionPlan",
    entityId: plan.id,
    summary: `Created subscription plan ${plan.name} (${plan.code})`,
    metadata: { monthlyPrice: data.monthlyPrice, allowOverage: data.allowOverage },
    ipAddress: meta.ipAddress,
  });

  return NextResponse.json({ plan }, { status: 201 });
}
