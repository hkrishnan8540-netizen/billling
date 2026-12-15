import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getRequestClientMeta, requireTenantApi } from "@/lib/auth";
import { shopSchema } from "@/lib/validation";
import { logAudit } from "@/lib/audit";

export async function PATCH(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = await requireTenantApi("shops:manage", { write: true });
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const existing = await prisma.shop.findFirst({ where: { id, tenantId: auth.tenantId } });
  if (!existing) {
    return NextResponse.json({ error: "Shop not found" }, { status: 404 });
  }

  const body = await req.json();
  const parsed = shopSchema.partial().omit({ code: true }).safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid shop update" }, { status: 400 });
  }

  const data = parsed.data;
  if (data.sectorId) {
    const allowedSec = await prisma.tenantSector.findUnique({
      where: { tenantId_sectorId: { tenantId: auth.tenantId, sectorId: data.sectorId } },
    });
    if (!allowedSec) {
      return NextResponse.json({ error: "Sector not assigned to tenant" }, { status: 403 });
    }
  }

  const shop = await prisma.shop.update({
    where: { id },
    data: {
      ...(data.name !== undefined && { name: data.name }),
      ...(data.sectorId !== undefined && { sectorId: data.sectorId }),
      ...(data.description !== undefined && { description: data.description }),
      ...(data.phone !== undefined && { phone: data.phone }),
      ...(data.email !== undefined && { email: data.email || null }),
      ...(data.address !== undefined && { address: data.address }),
      ...(data.taxNumber !== undefined && { taxNumber: data.taxNumber }),
      ...(data.invoicePrefix !== undefined && { invoicePrefix: data.invoicePrefix }),
      ...(data.isActive !== undefined && { isActive: data.isActive }),
    },
    include: { sector: true, branches: true },
  });

  const meta = await getRequestClientMeta();
  await logAudit({
    tenantId: auth.tenantId,
    actorId: auth.user.id,
    actorEmail: auth.user.email,
    actorRole: auth.user.role,
    action: "SHOP_UPDATED",
    entityType: "Shop",
    entityId: shop.id,
    summary: `Updated shop ${shop.name}`,
    ipAddress: meta.ipAddress,
  });

  return NextResponse.json({ shop });
}
