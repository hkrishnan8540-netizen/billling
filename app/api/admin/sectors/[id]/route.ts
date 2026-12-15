import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getRequestClientMeta, requireSuperAdminApi } from "@/lib/auth";
import { updateSectorSchema } from "@/lib/validation";
import { logAudit } from "@/lib/audit";

export async function PATCH(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = await requireSuperAdminApi();
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const body = await req.json();
  const parsed = updateSectorSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid sector update" }, { status: 400 });
  }

  const existing = await prisma.businessSector.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Sector not found" }, { status: 404 });
  }

  const data = parsed.data;
  const updated = await prisma.businessSector.update({
    where: { id },
    data: {
      ...(data.name !== undefined && { name: data.name }),
      ...(data.description !== undefined && { description: data.description }),
      ...(data.icon !== undefined && { icon: data.icon }),
      ...(data.isActive !== undefined && { isActive: data.isActive }),
      ...(data.modules !== undefined && { modulesJson: data.modules }),
    },
  });

  const meta = await getRequestClientMeta();
  await logAudit({
    actorId: auth.user.id,
    actorEmail: auth.user.email,
    actorRole: auth.user.role,
    action: "SECTOR_UPDATED",
    entityType: "BusinessSector",
    entityId: updated.id,
    summary: `Updated sector ${updated.name} (${updated.code})`,
    metadata: { modules: data.modules, isActive: data.isActive },
    ipAddress: meta.ipAddress,
  });

  return NextResponse.json({ sector: updated });
}
