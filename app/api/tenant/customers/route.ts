import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getRequestClientMeta, requireTenantApi } from "@/lib/auth";
import { customerSchema } from "@/lib/validation";
import { logAudit } from "@/lib/audit";

export async function GET(req: NextRequest) {
  const auth = await requireTenantApi();
  if (auth.error) return auth.error;

  const { searchParams } = new URL(req.url);
  const search = searchParams.get("search")?.trim() ?? "";
  const type = searchParams.get("type")?.trim() ?? "";

  const customers = await prisma.customer.findMany({
    where: {
      tenantId: auth.tenantId,
      ...(type ? { customerType: type as "RETAIL" | "B2B" | "PATIENT" | "VIP" } : {}),
      ...(search
        ? {
            OR: [
              { name: { contains: search, mode: "insensitive" as const } },
              { phone: { contains: search, mode: "insensitive" as const } },
              { email: { contains: search, mode: "insensitive" as const } },
            ],
          }
        : {}),
    },
    include: { _count: { select: { invoices: true } } },
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  return NextResponse.json({ customers });
}

export async function POST(req: NextRequest) {
  const auth = await requireTenantApi("customers:manage", { write: true });
  if (auth.error) return auth.error;

  const body = await req.json();
  const parsed = customerSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid customer data" }, { status: 400 });
  }

  const d = parsed.data;
  const customer = await prisma.customer.create({
    data: {
      tenantId: auth.tenantId,
      name: d.name,
      email: d.email || null,
      phone: d.phone ?? null,
      address: d.address ?? null,
      taxId: d.taxId ?? null,
      customerType: d.customerType,
      creditLimit: d.creditLimit,
      notes: d.notes ?? null,
      isActive: d.isActive,
    },
  });

  const meta = await getRequestClientMeta();
  await logAudit({
    tenantId: auth.tenantId,
    actorId: auth.user.id,
    actorEmail: auth.user.email,
    actorRole: auth.user.role,
    action: "CUSTOMER_CREATED",
    entityType: "Customer",
    entityId: customer.id,
    summary: `Created customer ${customer.name} (${customer.customerType})`,
    ipAddress: meta.ipAddress,
  });

  return NextResponse.json({ customer }, { status: 201 });
}
