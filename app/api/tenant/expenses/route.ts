import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { canAccessBranch, getAllowedBranchIds, getRequestClientMeta, requireTenantApi } from "@/lib/auth";
import { expenseSchema } from "@/lib/validation";
import { logAudit } from "@/lib/audit";

export async function GET(req: NextRequest) {
  const auth = await requireTenantApi("expenses:manage");
  if (auth.error) return auth.error;

  const { searchParams } = new URL(req.url);
  const branchId = searchParams.get("branchId")?.trim() ?? "";
  const category = searchParams.get("category")?.trim() ?? "";

  if (branchId && !canAccessBranch(auth.user, branchId)) {
    return NextResponse.json({ error: "Access denied to requested branch" }, { status: 403 });
  }

  const allowedBranchIds = getAllowedBranchIds(auth.user);
  const expenses = await prisma.expense.findMany({
    where: {
      tenantId: auth.tenantId,
      ...(branchId ? { branchId } : allowedBranchIds ? { branchId: { in: allowedBranchIds } } : {}),
      ...(category ? { category } : {}),
    },
    include: {
      branch: { select: { id: true, name: true, code: true } },
      recordedBy: { select: { fullName: true } },
    },
    orderBy: { expenseDate: "desc" },
    take: 100,
  });

  return NextResponse.json({ expenses });
}

export async function POST(req: NextRequest) {
  const auth = await requireTenantApi("expenses:manage", { write: true });
  if (auth.error) return auth.error;

  const body = await req.json();
  const parsed = expenseSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid expense" }, { status: 400 });
  }

  const d = parsed.data;
  if (!canAccessBranch(auth.user, d.branchId)) {
    return NextResponse.json({ error: "Access denied to selected branch" }, { status: 403 });
  }

  const branch = await prisma.branch.findFirst({ where: { id: d.branchId, tenantId: auth.tenantId } });
  if (!branch) {
    return NextResponse.json({ error: "Branch not found" }, { status: 404 });
  }

  const expense = await prisma.expense.create({
    data: {
      tenantId: auth.tenantId,
      branchId: branch.id,
      recordedById: auth.user.id,
      category: d.category,
      title: d.title,
      vendor: d.vendor ?? null,
      amount: d.amount,
      paymentMethod: d.paymentMethod,
      expenseDate: d.expenseDate ? new Date(d.expenseDate) : new Date(),
      notes: d.notes ?? null,
    },
    include: { branch: { select: { name: true, code: true } } },
  });

  const meta = await getRequestClientMeta();
  await logAudit({
    tenantId: auth.tenantId,
    actorId: auth.user.id,
    actorEmail: auth.user.email,
    actorRole: auth.user.role,
    action: "EXPENSE_RECORDED",
    entityType: "Expense",
    entityId: expense.id,
    summary: `Recorded expense ${expense.title} (${expense.amount}) at ${branch.code}`,
    ipAddress: meta.ipAddress,
  });

  return NextResponse.json({ expense }, { status: 201 });
}
