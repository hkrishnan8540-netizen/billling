import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireTenantApi } from "@/lib/auth";
import { supplierSchema } from "@/lib/validation";

export async function PATCH(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = await requireTenantApi("suppliers:manage", { write: true });
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const existing = await prisma.supplier.findFirst({ where: { id, tenantId: auth.tenantId } });
  if (!existing) {
    return NextResponse.json({ error: "Supplier not found" }, { status: 404 });
  }

  const body = await req.json();
  const parsed = supplierSchema.partial().safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid supplier update" }, { status: 400 });
  }

  const d = parsed.data;
  const supplier = await prisma.supplier.update({
    where: { id },
    data: {
      ...(d.name !== undefined && { name: d.name }),
      ...(d.contactPerson !== undefined && { contactPerson: d.contactPerson }),
      ...(d.email !== undefined && { email: d.email || null }),
      ...(d.phone !== undefined && { phone: d.phone }),
      ...(d.address !== undefined && { address: d.address }),
      ...(d.taxId !== undefined && { taxId: d.taxId }),
      ...(d.paymentTerms !== undefined && { paymentTerms: d.paymentTerms }),
      ...(d.isActive !== undefined && { isActive: d.isActive }),
    },
  });

  return NextResponse.json({ supplier });
}
