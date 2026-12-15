import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getRequestClientMeta, requireTenantApi } from "@/lib/auth";
import { productSchema } from "@/lib/validation";
import { logAudit } from "@/lib/audit";

export async function PATCH(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = await requireTenantApi("products:manage", { write: true });
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const existing = await prisma.product.findFirst({ where: { id, tenantId: auth.tenantId } });
  if (!existing) {
    return NextResponse.json({ error: "Product not found" }, { status: 404 });
  }

  const body = await req.json();
  const parsed = productSchema.partial().omit({ sku: true }).safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid product update" }, { status: 400 });
  }

  const d = parsed.data;
  const product = await prisma.product.update({
    where: { id },
    data: {
      ...(d.name !== undefined && { name: d.name }),
      ...(d.barcode !== undefined && { barcode: d.barcode }),
      ...(d.category !== undefined && { category: d.category }),
      ...(d.unit !== undefined && { unit: d.unit }),
      ...(d.costPrice !== undefined && { costPrice: d.costPrice }),
      ...(d.sellingPrice !== undefined && { sellingPrice: d.sellingPrice }),
      ...(d.wholesalePrice !== undefined && { wholesalePrice: d.wholesalePrice }),
      ...(d.minWholesaleQty !== undefined && { minWholesaleQty: d.minWholesaleQty }),
      ...(d.taxRate !== undefined && { taxRate: d.taxRate }),
      ...(d.lowStockThreshold !== undefined && { lowStockThreshold: d.lowStockThreshold }),
      ...(d.isActive !== undefined && { isActive: d.isActive }),
      ...(d.trackBatchExpiry !== undefined && { trackBatchExpiry: d.trackBatchExpiry }),
      ...(d.batchNumber !== undefined && { batchNumber: d.batchNumber }),
      ...(d.expiryDate !== undefined && { expiryDate: d.expiryDate ? new Date(d.expiryDate) : null }),
      ...(d.requiresPrescription !== undefined && { requiresPrescription: d.requiresPrescription }),
      ...(d.trackSerial !== undefined && { trackSerial: d.trackSerial }),
      ...(d.warrantyMonths !== undefined && { warrantyMonths: d.warrantyMonths }),
      ...(d.sectorAttributes !== undefined && {
        sectorAttributesJson: d.sectorAttributes as Prisma.InputJsonValue,
      }),
    },
  });

  const meta = await getRequestClientMeta();
  await logAudit({
    tenantId: auth.tenantId,
    actorId: auth.user.id,
    actorEmail: auth.user.email,
    actorRole: auth.user.role,
    action: "PRODUCT_UPDATED",
    entityType: "Product",
    entityId: id,
    summary: `Updated product ${product.name}`,
    ipAddress: meta.ipAddress,
  });

  return NextResponse.json({ product });
}
