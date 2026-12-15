import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getRequestClientMeta, requireSuperAdminApi } from "@/lib/auth";
import { createSectorSchema } from "@/lib/validation";
import { logAudit } from "@/lib/audit";
import { SECTOR_MODULES_CATALOG } from "@/lib/constants";

export async function GET() {
  const auth = await requireSuperAdminApi();
  if (auth.error) return auth.error;

  const sectors = await prisma.businessSector.findMany({
    include: {
      _count: { select: { tenantSectors: true, shops: true } },
    },
    orderBy: { name: "asc" },
  });

  return NextResponse.json({
    sectors: sectors.map((s) => ({
      ...s,
      modules: Array.isArray(s.modulesJson) ? s.modulesJson : [],
      availableCatalog: SECTOR_MODULES_CATALOG[s.code] ?? [],
    })),
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireSuperAdminApi();
  if (auth.error) return auth.error;

  const body = await req.json();
  const parsed = createSectorSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid sector payload" }, { status: 400 });
  }

  const data = parsed.data;
  const existing = await prisma.businessSector.findUnique({ where: { code: data.code } });
  if (existing) {
    return NextResponse.json({ error: `Sector code ${data.code} already exists` }, { status: 409 });
  }

  const sector = await prisma.businessSector.create({
    data: {
      code: data.code,
      name: data.name,
      description: data.description ?? null,
      icon: data.icon,
      isActive: data.isActive,
      modulesJson: data.modules,
    },
  });

  const meta = await getRequestClientMeta();
  await logAudit({
    actorId: auth.user.id,
    actorEmail: auth.user.email,
    actorRole: auth.user.role,
    action: "SECTOR_CREATED",
    entityType: "BusinessSector",
    entityId: sector.id,
    summary: `Created sector ${sector.name} (${sector.code})`,
    metadata: { modules: data.modules },
    ipAddress: meta.ipAddress,
  });

  return NextResponse.json({ sector }, { status: 201 });
}
