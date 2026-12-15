import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireTenantApi } from "@/lib/auth";
import { customerSchema } from "@/lib/validation";

export async function PATCH(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = await requireTenantApi("customers:manage", { write: true });
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const existing = await prisma.customer.findFirst({ where: { id, tenantId: auth.tenantId } });
  if (!existing) {
    return NextResponse.json({ error: "Customer not found" }, { status: 404 });
  }

  const body = await req.json();
  const parsed = customerSchema.partial().safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid customer update" }, { status: 400 });
  }

  const d = parsed.data;
  const customer = await prisma.customer.update({
    where: { id },
    data: {
      ...(d.name !== undefined && { name: d.name }),
      ...(d.email !== undefined && { email: d.email || null }),
      ...(d.phone !== undefined && { phone: d.phone }),
      ...(d.address !== undefined && { address: d.address }),
      ...(d.taxId !== undefined && { taxId: d.taxId }),
      ...(d.customerType !== undefined && { customerType: d.customerType }),
      ...(d.creditLimit !== undefined && { creditLimit: d.creditLimit }),
      ...(d.notes !== undefined && { notes: d.notes }),
      ...(d.isActive !== undefined && { isActive: d.isActive }),
    },
  });

  return NextResponse.json({ customer });
}
