import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireTenantApi } from "@/lib/auth";

export async function GET(req: NextRequest) {
  const auth = await requireTenantApi("reports:view");
  if (auth.error) return auth.error;

  const { searchParams } = new URL(req.url);
  const page = Math.max(1, Number(searchParams.get("page") ?? 1));
  const pageSize = 20;

  const [total, logs] = await Promise.all([
    prisma.auditLog.count({ where: { tenantId: auth.tenantId } }),
    prisma.auditLog.findMany({
      where: { tenantId: auth.tenantId },
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);

  return NextResponse.json({
    logs,
    pagination: { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) },
  });
}
