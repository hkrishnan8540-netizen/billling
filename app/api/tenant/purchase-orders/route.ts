import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { canAccessBranch, getAllowedBranchIds, getRequestClientMeta, requireTenantApi } from "@/lib/auth";
import { purchaseOrderSchema } from "@/lib/validation";
import { logAudit } from "@/lib/audit";

export async function GET() {
  const auth = await requireTenantApi("suppliers:manage");
  if (auth.error) return auth.error;

  const allowedBranchIds = getAllowedBranchIds(auth.user);
  const purchaseOrders = await prisma.purchaseOrder.findMany({
    where: {
      tenantId: auth.tenantId,
      ...(allowedBranchIds ? { branchId: { in: allowedBranchIds } } : {}),
    },
    include: {
      branch: { select: { name: true, code: true } },
      supplier: { select: { name: true } },
      items: { include: { product: { select: { name: true, sku: true, unit: true } } } },
    },
    orderBy: { createdAt: "desc" },
    take: 50,
  });

  return NextResponse.json({ purchaseOrders });
}

export async function POST(req: NextRequest) {
  const auth = await requireTenantApi("suppliers:manage", { write: true });
  if (auth.error) return auth.error;

  const body = await req.json();
  const parsed = purchaseOrderSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid purchase order" }, { status: 400 });
  }

  const d = parsed.data;
  if (!canAccessBranch(auth.user, d.branchId)) {
    return NextResponse.json({ error: "Access denied to requested branch" }, { status: 403 });
  }

  const [branch, supplier] = await Promise.all([
    prisma.branch.findFirst({ where: { id: d.branchId, tenantId: auth.tenantId } }),
    prisma.supplier.findFirst({ where: { id: d.supplierId, tenantId: auth.tenantId } }),
  ]);
  if (!branch || !supplier) {
    return NextResponse.json({ error: "Branch or supplier not found" }, { status: 404 });
  }

  const poNumber = `PO-${branch.code}-${Date.now().toString(36).toUpperCase()}`;
  const totalAmount = d.items.reduce((sum, item) => sum + item.quantity * item.unitCost, 0);

  const po = await prisma.$transaction(async (tx) => {
    const created = await tx.purchaseOrder.create({
      data: {
        tenantId: auth.tenantId,
        branchId: branch.id,
        supplierId: supplier.id,
        createdById: auth.user.id,
        poNumber,
        status: d.status,
        totalAmount,
        notes: d.notes ?? null,
        receivedAt: d.status === "RECEIVED" ? new Date() : null,
        items: {
          create: d.items.map((item) => ({
            productId: item.productId,
            quantity: item.quantity,
            unitCost: item.unitCost,
            batchNumber: item.batchNumber ?? null,
            expiryDate: item.expiryDate ? new Date(item.expiryDate) : null,
            lineTotal: Number((item.quantity * item.unitCost).toFixed(2)),
          })),
        },
      },
      include: { items: true },
    });

    if (d.status === "RECEIVED") {
      for (const item of d.items) {
        const existingInv = await tx.inventoryItem.findUnique({
          where: { branchId_productId: { branchId: branch.id, productId: item.productId } },
        });
        const nextQty = Number(existingInv?.quantity ?? 0) + item.quantity;

        await tx.inventoryItem.upsert({
          where: { branchId_productId: { branchId: branch.id, productId: item.productId } },
          update: {
            quantity: nextQty,
            ...(item.batchNumber && { batchNumber: item.batchNumber }),
            ...(item.expiryDate && { expiryDate: new Date(item.expiryDate) }),
          },
          create: {
            tenantId: auth.tenantId,
            branchId: branch.id,
            productId: item.productId,
            quantity: nextQty,
            batchNumber: item.batchNumber ?? null,
            expiryDate: item.expiryDate ? new Date(item.expiryDate) : null,
          },
        });

        await tx.stockMovement.create({
          data: {
            tenantId: auth.tenantId,
            branchId: branch.id,
            productId: item.productId,
            userId: auth.user.id,
            type: "IN",
            quantityDelta: item.quantity,
            balanceAfter: nextQty,
            referenceType: "PURCHASE_ORDER",
            referenceId: created.id,
            notes: `Received via ${poNumber}`,
          },
        });
      }
    }

    return created;
  });

  const meta = await getRequestClientMeta();
  await logAudit({
    tenantId: auth.tenantId,
    actorId: auth.user.id,
    actorEmail: auth.user.email,
    actorRole: auth.user.role,
    action: "PURCHASE_ORDER_CREATED",
    entityType: "PurchaseOrder",
    entityId: po.id,
    summary: `Created ${poNumber} (${d.status}) for ${supplier.name}`,
    ipAddress: meta.ipAddress,
  });

  return NextResponse.json({ purchaseOrder: po }, { status: 201 });
}
