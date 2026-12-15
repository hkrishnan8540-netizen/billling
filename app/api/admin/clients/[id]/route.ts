import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getRequestClientMeta, requireSuperAdminApi } from "@/lib/auth";
import { updateClientSchema } from "@/lib/validation";
import { getTenantUsageSummary } from "@/lib/subscription";
import { logAudit } from "@/lib/audit";

export async function GET(_req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = await requireSuperAdminApi();
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const tenant = await prisma.tenant.findUnique({
    where: { id },
    include: {
      primarySector: true,
      sectors: { include: { sector: true } },
      subscription: { include: { plan: true } },
      shops: { include: { sector: true, branches: true } },
      users: {
        select: { id: true, email: true, fullName: true, role: true, isActive: true, lastLoginAt: true },
        orderBy: { createdAt: "asc" },
      },
      billingRecords: { orderBy: { createdAt: "desc" }, take: 12 },
    },
  });

  if (!tenant) {
    return NextResponse.json({ error: "Client not found" }, { status: 404 });
  }

  const usage = await getTenantUsageSummary(id);
  return NextResponse.json({ client: tenant, usage });
}

export async function PATCH(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = await requireSuperAdminApi();
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const body = await req.json();
  const parsed = updateClientSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid client update" }, { status: 400 });
  }

  const existing = await prisma.tenant.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Client not found" }, { status: 404 });
  }

  const data = parsed.data;

  const updated = await prisma.$transaction(async (tx) => {
    const tenant = await tx.tenant.update({
      where: { id },
      data: {
        ...(data.name !== undefined && { name: data.name }),
        ...(data.legalName !== undefined && { legalName: data.legalName }),
        ...(data.taxId !== undefined && { taxId: data.taxId }),
        ...(data.email !== undefined && { email: data.email }),
        ...(data.phone !== undefined && { phone: data.phone }),
        ...(data.address !== undefined && { address: data.address }),
        ...(data.currency !== undefined && { currency: data.currency }),
        ...(data.status !== undefined && { status: data.status }),
        ...(data.primarySectorId !== undefined && { primarySectorId: data.primarySectorId }),
        ...(data.maxShops !== undefined && { maxShops: data.maxShops }),
        ...(data.maxBranches !== undefined && { maxBranches: data.maxBranches }),
        ...(data.maxEmployees !== undefined && { maxEmployees: data.maxEmployees }),
      },
    });

    if (data.status === "SUSPENDED" || data.status === "CANCELLED") {
      await tx.session.deleteMany({ where: { user: { tenantId: id } } });
      await tx.tenantSubscription.updateMany({
        where: { tenantId: id },
        data: { status: data.status === "SUSPENDED" ? "SUSPENDED" : "CANCELLED" },
      });
    } else if (data.status === "ACTIVE") {
      await tx.tenantSubscription.updateMany({
        where: { tenantId: id },
        data: { status: "ACTIVE" },
      });
    }

    if (data.sectorAssignments) {
      await tx.tenantSector.deleteMany({ where: { tenantId: id } });
      for (const assign of data.sectorAssignments) {
        await tx.tenantSector.create({
          data: {
            tenantId: id,
            sectorId: assign.sectorId,
            isPrimary: assign.isPrimary,
            enabledModulesJson: assign.enabledModules,
          },
        });
      }
    }

    return tenant;
  });

  const meta = await getRequestClientMeta();
  await logAudit({
    tenantId: id,
    actorId: auth.user.id,
    actorEmail: auth.user.email,
    actorRole: auth.user.role,
    action: data.status ? `CLIENT_STATUS_${data.status}` : "CLIENT_UPDATED",
    entityType: "Tenant",
    entityId: id,
    summary: `Updated client ${updated.name}${data.status ? ` (status: ${data.status})` : ""}`,
    metadata: parsed.data,
    ipAddress: meta.ipAddress,
  });

  return NextResponse.json({ client: updated });
}
