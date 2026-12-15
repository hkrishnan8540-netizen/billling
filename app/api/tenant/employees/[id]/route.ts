import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getRequestClientMeta, hashPassword, requireTenantApi } from "@/lib/auth";
import { updateEmployeeSchema } from "@/lib/validation";
import { logAudit } from "@/lib/audit";

export async function PATCH(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = await requireTenantApi("employees:manage", { write: true });
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const existing = await prisma.user.findFirst({
    where: { id, tenantId: auth.tenantId, role: { not: "CLIENT_OWNER" } },
  });
  if (!existing) {
    return NextResponse.json({ error: "Employee not found" }, { status: 404 });
  }

  const body = await req.json();
  const parsed = updateEmployeeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid employee update" }, { status: 400 });
  }

  const data = parsed.data;
  let branchesToAssign: Array<{ id: string; shopId: string }> | null = null;
  if (data.branchIds) {
    const branches = await prisma.branch.findMany({
      where: { id: { in: data.branchIds }, tenantId: auth.tenantId, isActive: true },
      select: { id: true, shopId: true },
    });
    if (branches.length !== data.branchIds.length) {
      return NextResponse.json({ error: "Invalid branch assignment" }, { status: 403 });
    }
    branchesToAssign = branches;
  }

  const passwordHash = data.password ? await hashPassword(data.password) : undefined;

  const updated = await prisma.$transaction(async (tx) => {
    const u = await tx.user.update({
      where: { id },
      data: {
        ...(data.fullName !== undefined && { fullName: data.fullName }),
        ...(data.phone !== undefined && { phone: data.phone }),
        ...(data.role !== undefined && { role: data.role }),
        ...(data.customRoleId !== undefined && { customRoleId: data.customRoleId || null }),
        ...(data.mustResetPassword !== undefined && { mustResetPassword: data.mustResetPassword }),
        ...(data.permissions !== undefined && { permissions: data.permissions }),
        ...(data.isActive !== undefined && { isActive: data.isActive }),
        ...(passwordHash && { passwordHash }),
      },
    });

    if (data.isActive === false) {
      await tx.session.deleteMany({ where: { userId: id } });
    }

    if (branchesToAssign) {
      await tx.employeeBranchAccess.deleteMany({ where: { userId: id, tenantId: auth.tenantId } });
      const primaryId =
        data.primaryBranchId && branchesToAssign.some((b) => b.id === data.primaryBranchId)
          ? data.primaryBranchId
          : branchesToAssign[0].id;
      for (const b of branchesToAssign) {
        await tx.employeeBranchAccess.create({
          data: {
            tenantId: auth.tenantId,
            userId: id,
            shopId: b.shopId,
            branchId: b.id,
            isPrimary: b.id === primaryId,
          },
        });
      }
    }

    return u;
  });

  const meta = await getRequestClientMeta();
  await logAudit({
    tenantId: auth.tenantId,
    actorId: auth.user.id,
    actorEmail: auth.user.email,
    actorRole: auth.user.role,
    action: "EMPLOYEE_UPDATED",
    entityType: "User",
    entityId: id,
    summary: `Updated employee ${updated.fullName} (${updated.role})`,
    ipAddress: meta.ipAddress,
  });

  return NextResponse.json({
    employee: {
      id: updated.id,
      email: updated.email,
      fullName: updated.fullName,
      role: updated.role,
      permissions: updated.permissions,
      isActive: updated.isActive,
    },
  });
}
