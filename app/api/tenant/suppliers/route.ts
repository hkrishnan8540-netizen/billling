import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireTenantApi } from "@/lib/auth";
import { supplierSchema } from "@/lib/validation";

export async function GET(req: NextRequest) {
  const auth = await requireTenantApi();
  if (auth.error) return auth.error;

  const { searchParams } = new URL(req.url);
  const search = searchParams.get("search")?.trim() ?? "";

  const suppliers = await prisma.supplier.findMany({
    where: {
      tenantId: auth.tenantId,
      ...(search
        ? {
            OR: [
              { name: { contains: search, mode: "insensitive" as const } },
              { contactPerson: { contains: search, mode: "insensitive" as const } },
              { phone: { contains: search, mode: "insensitive" as const } },
            ],
          }
        : {}),
    },
    include: { _count: { select: { purchaseOrders: true } } },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({ suppliers });
}

export async function POST(req: NextRequest) {
  const auth = await requireTenantApi("suppliers:manage", { write: true });
  if (auth.error) return auth.error;

  const body = await req.json();
  const parsed = supplierSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid supplier data" }, { status: 400 });
  }

  const d = parsed.data;
  const supplier = await prisma.supplier.create({
    data: {
      tenantId: auth.tenantId,
      name: d.name,
      contactPerson: d.contactPerson ?? null,
      email: d.email || null,
      phone: d.phone ?? null,
      address: d.address ?? null,
      taxId: d.taxId ?? null,
      paymentTerms: d.paymentTerms ?? null,
      isActive: d.isActive,
    },
  });

  return NextResponse.json({ supplier }, { status: 201 });
}
