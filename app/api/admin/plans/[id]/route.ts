import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getRequestClientMeta, requireSuperAdminApi } from "@/lib/auth";
import { subscriptionPlanSchema } from "@/lib/validation";
import { logAudit } from "@/lib/audit";

export async function PATCH(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = await requireSuperAdminApi();
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const body = await req.json();
  const parsed = subscriptionPlanSchema.partial().omit({ code: true }).safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid plan update" }, { status: 400 });
  }

  const existing = await prisma.subscriptionPlan.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Plan not found" }, { status: 404 });
  }

  const plan = await prisma.subscriptionPlan.update({
    where: { id },
    data: parsed.data,
  });

  const meta = await getRequestClientMeta();
  await logAudit({
    actorId: auth.user.id,
    actorEmail: auth.user.email,
    actorRole: auth.user.role,
    action: "PLAN_UPDATED",
    entityType: "SubscriptionPlan",
    entityId: plan.id,
    summary: `Updated plan ${plan.name} (${plan.code})`,
    metadata: parsed.data,
    ipAddress: meta.ipAddress,
  });

  return NextResponse.json({ plan });
}
