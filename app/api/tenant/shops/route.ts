import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAllowedBranchIds, getRequestClientMeta, requireTenantApi } from "@/lib/auth";
import { shopSchema } from "@/lib/validation";
import { enforceSubscriptionLimit } from "@/lib/subscription";
import { logAudit } from "@/lib/audit";

export async function GET() {
  const auth = await requireTenantApi();
  if (auth.error) return auth.error;

  const allowedBranchIds = getAllowedBranchIds(auth.user);
  const allowedShopIds = allowedBranchIds
    ? Array.from(new Set(auth.user.assignedBranches.map((b) => b.shopId)))
    : null;

  const shops = await prisma.shop.findMany({
    where: {
      tenantId: auth.tenantId,
      ...(allowedShopIds ? { id: { in: allowedShopIds } } : {}),
    },
    include: {
      sector: true,
      branches: {
        where: allowedBranchIds ? { id: { in: allowedBranchIds } } : undefined,
        orderBy: [{ isHeadOffice: "desc" }, { name: "asc" }],
      },
    },
    orderBy: { createdAt: "asc" },
  });

  return NextResponse.json({ shops });
}

export async function POST(req: NextRequest) {
  const auth = await requireTenantApi("shops:manage", { write: true });
  if (auth.error) return auth.error;

  const limitCheck = await enforceSubscriptionLimit(auth.tenantId, "shops", 1);
  if (!limitCheck.allowed) {
    return NextResponse.json({ error: limitCheck.reason, code: "SUBSCRIPTION_LIMIT_REACHED" }, { status: 403 });
  }

  const body = await req.json();
  const parsed = shopSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid shop payload" }, { status: 400 });
  }

  const data = parsed.data;

  // Verify the sector is assigned to this tenant
  const tenantSector = await prisma.tenantSector.findUnique({
    where: { tenantId_sectorId: { tenantId: auth.tenantId, sectorId: data.sectorId } },
  });
  if (!tenantSector) {
    return NextResponse.json(
      { error: "Selected sector is not assigned to your organization" },
      { status: 403 }
    );
  }

  const duplicate = await prisma.shop.findUnique({
    where: { tenantId_code: { tenantId: auth.tenantId, code: data.code } },
  });
  if (duplicate) {
    return NextResponse.json({ error: `Shop code ${data.code} already exists` }, { status: 409 });
  }

  const shop = await prisma.shop.create({
    data: {
      tenantId: auth.tenantId,
      sectorId: data.sectorId,
      name: data.name,
      code: data.code,
      description: data.description ?? null,
      phone: data.phone ?? null,
      email: data.email || null,
      address: data.address ?? null,
      taxNumber: data.taxNumber ?? null,
      invoicePrefix: data.invoicePrefix,
      isActive: data.isActive,
    },
    include: { sector: true, branches: true },
  });

  const meta = await getRequestClientMeta();
  await logAudit({
    tenantId: auth.tenantId,
    actorId: auth.user.id,
    actorEmail: auth.user.email,
    actorRole: auth.user.role,
    action: "SHOP_CREATED",
    entityType: "Shop",
    entityId: shop.id,
    summary: `Created shop ${shop.name} (${shop.code})`,
    ipAddress: meta.ipAddress,
  });

  return NextResponse.json({ shop, overageApplied: limitCheck.isOverage }, { status: 201 });
}
