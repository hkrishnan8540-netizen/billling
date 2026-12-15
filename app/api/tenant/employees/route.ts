import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getRequestClientMeta, hashPassword, requireTenantApi } from "@/lib/auth";
import { createEmployeeSchema } from "@/lib/validation";
import { DEFAULT_ROLE_PERMISSIONS } from "@/lib/constants";
import { enforceSubscriptionLimit } from "@/lib/subscription";
import { logAudit } from "@/lib/audit";

export async function GET() {
  const auth = await requireTenantApi("employees:manage");
  if (auth.error) return auth.error;

  const employees = await prisma.user.findMany({
    where: {
      tenantId: auth.tenantId,
      role: { not: "CLIENT_OWNER" },
    },
    select: {
      id: true,
      email: true,
      fullName: true,
      phone: true,
      role: true,
      customRoleId: true,
      customRole: { select: { id: true, name: true } },
      mustResetPassword: true,
      permissions: true,
      isActive: true,
      lastLoginAt: true,
      createdAt: true,
      branchAccess: {
        include: {
          branch: { select: { id: true, name: true, code: true } },
          shop: { select: { id: true, name: true } },
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({ employees });
}

export async function POST(req: NextRequest) {
  const auth = await requireTenantApi("employees:manage", { write: true });
  if (auth.error) return auth.error;

  const limitCheck = await enforceSubscriptionLimit(auth.tenantId, "employees", 1);
  if (!limitCheck.allowed) {
    return NextResponse.json({ error: limitCheck.reason, code: "SUBSCRIPTION_LIMIT_REACHED" }, { status: 403 });
  }

  const body = await req.json();
  const parsed = createEmployeeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid employee payload" },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const emailExists = await prisma.user.findUnique({ where: { email: data.email } });
  if (emailExists) {
    return NextResponse.json({ error: "A user with this email already exists" }, { status: 409 });
  }

  const branches = await prisma.branch.findMany({
    where: { id: { in: data.branchIds }, tenantId: auth.tenantId, isActive: true },
  });
  if (branches.length !== data.branchIds.length) {
    return NextResponse.json({ error: "One or more selected branches do not belong to your organization" }, { status: 403 });
  }

  const passwordHash = await hashPassword(data.password);
  const permissions =
    data.permissions && data.permissions.length > 0 ? data.permissions : DEFAULT_ROLE_PERMISSIONS[data.role];
  const primaryBranchId =
    data.primaryBranchId && data.branchIds.includes(data.primaryBranchId) ? data.primaryBranchId : branches[0].id;

  const employee = await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        tenantId: auth.tenantId,
        email: data.email,
        passwordHash,
        fullName: data.fullName,
        phone: data.phone ?? null,
        role: data.role,
        customRoleId: data.customRoleId ?? null,
        mustResetPassword: data.mustResetPassword,
        permissions,
        isActive: data.isActive,
      },
    });

    for (const br of branches) {
      await tx.employeeBranchAccess.create({
        data: {
          tenantId: auth.tenantId,
          userId: user.id,
          shopId: br.shopId,
          branchId: br.id,
          isPrimary: br.id === primaryBranchId,
        },
      });
    }

    return user;
  });

  const meta = await getRequestClientMeta();
  await logAudit({
    tenantId: auth.tenantId,
    actorId: auth.user.id,
    actorEmail: auth.user.email,
    actorRole: auth.user.role,
    action: "EMPLOYEE_CREATED",
    entityType: "User",
    entityId: employee.id,
    summary: `Created employee ${employee.fullName} (${employee.role})`,
    metadata: { branchIds: data.branchIds, permissions },
    ipAddress: meta.ipAddress,
  });

  return NextResponse.json(
    {
      employee: {
        id: employee.id,
        email: employee.email,
        fullName: employee.fullName,
        role: employee.role,
        permissions: employee.permissions,
        isActive: employee.isActive,
      },
      overageApplied: limitCheck.isOverage,
    },
    { status: 201 }
  );
}
