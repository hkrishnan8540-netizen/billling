import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAllowedBranchIds, getRequestClientMeta, requireTenantApi } from "@/lib/auth";
import { branchSchema } from "@/lib/validation";
import { enforceSubscriptionLimit } from "@/lib/subscription";
import { logAudit } from "@/lib/audit";

export async function GET() {
  const auth = await requireTenantApi();
  if (auth.error) return auth.error;

  const allowedBranchIds = getAllowedBranchIds(auth.user);
  const branches = await prisma.branch.findMany({
    where: {
      tenantId: auth.tenantId,
      ...(allowedBranchIds ? { id: { in: allowedBranchIds } } : {}),
    },
    include: {
      shop: { include: { sector: true } },
      _count: { select: { employeeAccess: true, invoices: true, inventoryItems: true } },
    },
    orderBy: [{ isHeadOffice: "desc" }, { name: "asc" }],
  });

  return NextResponse.json({ branches });
}

export async function POST(req: NextRequest) {
  const auth = await requireTenantApi("shops:manage", { write: true });
  if (auth.error) return auth.error;

  const limitCheck = await enforceSubscriptionLimit(auth.tenantId, "branches", 1);
  if (!limitCheck.allowed) {
    return NextResponse.json({ error: limitCheck.reason, code: "SUBSCRIPTION_LIMIT_REACHED" }, { status: 403 });
  }

  const body = await req.json();
  const parsed = branchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid branch input" }, { status: 400 });
  }

  const data = parsed.data;
  const shop = await prisma.shop.findFirst({ where: { id: data.shopId, tenantId: auth.tenantId } });
  if (!shop) {
    return NextResponse.json({ error: "Parent shop not found in your organization" }, { status: 404 });
  }

  const duplicate = await prisma.branch.findUnique({
    where: { tenantId_code: { tenantId: auth.tenantId, code: data.code } },
  });
  if (duplicate) {
    return NextResponse.json({ error: `Branch code ${data.code} already exists` }, { status: 409 });
  }

  const branch = await prisma.branch.create({
    data: {
      tenantId: auth.tenantId,
      shopId: shop.id,
      name: data.name,
      code: data.code,
      phone: data.phone ?? null,
      email: data.email || null,
      address: data.address ?? null,
      city: data.city ?? null,
      state: data.state ?? null,
      isHeadOffice: data.isHeadOffice,
      isActive: data.isActive,
    },
    include: { shop: { include: { sector: true } } },
  });

  const meta = await getRequestClientMeta();
  await logAudit({
    tenantId: auth.tenantId,
    actorId: auth.user.id,
    actorEmail: auth.user.email,
    actorRole: auth.user.role,
    action: "BRANCH_CREATED",
    entityType: "Branch",
    entityId: branch.id,
    summary: `Created branch ${branch.name} (${branch.code}) under ${shop.name}`,
    ipAddress: meta.ipAddress,
  });

  return NextResponse.json({ branch, overageApplied: limitCheck.isOverage }, { status: 201 });
}
