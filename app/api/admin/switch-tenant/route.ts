import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getRequestClientMeta, requireSuperAdminApi } from "@/lib/auth";
import { logAudit } from "@/lib/audit";

const switchSchema = z.object({
  tenantId: z.string().nullable(),
});

export async function POST(req: NextRequest) {
  const auth = await requireSuperAdminApi();
  if (auth.error) return auth.error;

  const body = await req.json();
  const parsed = switchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid tenant switch payload" }, { status: 400 });
  }

  const meta = await getRequestClientMeta();
  const { tenantId } = parsed.data;

  if (!tenantId) {
    await prisma.session.update({
      where: { id: auth.user.sessionId },
      data: { impersonatedTenantId: null },
    });
    await logAudit({
      tenantId: auth.user.impersonatedTenantId,
      actorId: auth.user.id,
      actorEmail: auth.user.email,
      actorRole: auth.user.role,
      action: "ADMIN_TENANT_SWITCH_OUT",
      entityType: "Session",
      entityId: auth.user.sessionId,
      summary: `Super Admin exited client support view`,
      ipAddress: meta.ipAddress,
    });
    return NextResponse.json({ redirectTo: "/admin" });
  }

  const tenant = await prisma.tenant.findUnique({ where: { id: tenantId } });
  if (!tenant) {
    return NextResponse.json({ error: "Client workspace not found" }, { status: 404 });
  }

  await prisma.session.update({
    where: { id: auth.user.sessionId },
    data: { impersonatedTenantId: tenant.id },
  });

  await logAudit({
    tenantId: tenant.id,
    actorId: auth.user.id,
    actorEmail: auth.user.email,
    actorRole: auth.user.role,
    action: "ADMIN_TENANT_SWITCH_IN",
    entityType: "Tenant",
    entityId: tenant.id,
    summary: `Super Admin switched into ${tenant.name} workspace (audited support mode)`,
    ipAddress: meta.ipAddress,
  });

  return NextResponse.json({ redirectTo: "/app", tenantName: tenant.name });
}
