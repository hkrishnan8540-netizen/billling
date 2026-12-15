import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getRequestClientMeta, requireTenantApi } from "@/lib/auth";
import { branchSchema } from "@/lib/validation";
import { logAudit } from "@/lib/audit";

export async function PATCH(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = await requireTenantApi("shops:manage", { write: true });
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const existing = await prisma.branch.findFirst({ where: { id, tenantId: auth.tenantId } });
  if (!existing) {
    return NextResponse.json({ error: "Branch not found" }, { status: 404 });
  }

  const body = await req.json();
  const parsed = branchSchema.partial().omit({ code: true, shopId: true }).safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid branch update" }, { status: 400 });
  }

  const data = parsed.data;
  const branch = await prisma.branch.update({
    where: { id },
    data: {
      ...(data.name !== undefined && { name: data.name }),
      ...(data.phone !== undefined && { phone: data.phone }),
      ...(data.email !== undefined && { email: data.email || null }),
      ...(data.address !== undefined && { address: data.address }),
      ...(data.city !== undefined && { city: data.city }),
      ...(data.state !== undefined && { state: data.state }),
      ...(data.isHeadOffice !== undefined && { isHeadOffice: data.isHeadOffice }),
      ...(data.isActive !== undefined && { isActive: data.isActive }),
    },
  });

  const meta = await getRequestClientMeta();
  await logAudit({
    tenantId: auth.tenantId,
    actorId: auth.user.id,
    actorEmail: auth.user.email,
    actorRole: auth.user.role,
    action: "BRANCH_UPDATED",
    entityType: "Branch",
    entityId: branch.id,
    summary: `Updated branch ${branch.name}`,
    ipAddress: meta.ipAddress,
  });

  return NextResponse.json({ branch });
}
