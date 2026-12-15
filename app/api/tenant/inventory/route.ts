import { NextRequest, NextResponse } from "next/server";
import { StockMovementType } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { canAccessBranch, getAllowedBranchIds, getRequestClientMeta, requireTenantApi } from "@/lib/auth";
import { stockAdjustmentSchema } from "@/lib/validation";
import { logAudit } from "@/lib/audit";

export async function GET(req: NextRequest) {
  const auth = await requireTenantApi();
  if (auth.error) return auth.error;

  const { searchParams } = new URL(req.url);
  const branchId = searchParams.get("branchId")?.trim() ?? "";
  const lowStockOnly = searchParams.get("lowStockOnly") === "true";

  if (branchId && !canAccessBranch(auth.user, branchId)) {
    return NextResponse.json({ error: "Access denied to requested branch" }, { status: 403 });
  }

  const allowedBranchIds = getAllowedBranchIds(auth.user);
  const branchFilter = branchId
    ? { branchId }
    : allowedBranchIds
      ? { branchId: { in: allowedBranchIds } }
      : {};

  const [items, movements] = await Promise.all([
    prisma.inventoryItem.findMany({
      where: { tenantId: auth.tenantId, ...branchFilter },
      include: {
        branch: { select: { id: true, name: true, code: true } },
        product: true,
      },
      orderBy: [{ quantity: "asc" }],
    }),
    prisma.stockMovement.findMany({
      where: { tenantId: auth.tenantId, ...branchFilter },
      include: {
        branch: { select: { name: true, code: true } },
        product: { select: { name: true, sku: true, unit: true } },
        user: { select: { fullName: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 40,
    }),
  ]);

  const filteredItems = lowStockOnly
    ? items.filter((it) => Number(it.quantity) <= it.product.lowStockThreshold)
    : items;

  return NextResponse.json({ items: filteredItems, movements });
}

export async function POST(req: NextRequest) {
  const auth = await requireTenantApi("inventory:manage", { write: true });
  if (auth.error) return auth.error;

  const body = await req.json();
  const parsed = stockAdjustmentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid stock adjustment" }, { status: 400 });
  }

  const d = parsed.data;
  if (!canAccessBranch(auth.user, d.branchId)) {
    return NextResponse.json({ error: "Access denied to requested branch" }, { status: 403 });
  }

  const [branch, product] = await Promise.all([
    prisma.branch.findFirst({ where: { id: d.branchId, tenantId: auth.tenantId } }),
    prisma.product.findFirst({ where: { id: d.productId, tenantId: auth.tenantId } }),
  ]);
  if (!branch || !product) {
    return NextResponse.json({ error: "Branch or product not found" }, { status: 404 });
  }

  const result = await prisma.$transaction(async (tx) => {
    const existing = await tx.inventoryItem.findUnique({
      where: { branchId_productId: { branchId: d.branchId, productId: d.productId } },
    });
    const currentQty = Number(existing?.quantity ?? 0);
    let delta = d.quantity;
    let nextQty = currentQty;

    if (d.type === "IN") {
      nextQty = currentQty + d.quantity;
    } else if (d.type === "OUT") {
      if (currentQty < d.quantity) {
        throw new Error(`Insufficient stock (${currentQty} available, ${d.quantity} requested)`);
      }
      delta = -d.quantity;
      nextQty = currentQty - d.quantity;
    } else {
      // ADJUSTMENT sets exact target quantity
      delta = d.quantity - currentQty;
      nextQty = d.quantity;
    }

    const inv = await tx.inventoryItem.upsert({
      where: { branchId_productId: { branchId: d.branchId, productId: d.productId } },
      update: {
        quantity: nextQty,
        ...(d.batchNumber !== undefined && { batchNumber: d.batchNumber }),
        ...(d.expiryDate !== undefined && { expiryDate: d.expiryDate ? new Date(d.expiryDate) : null }),
        ...(d.rackLocation !== undefined && { rackLocation: d.rackLocation }),
      },
      create: {
        tenantId: auth.tenantId,
        branchId: d.branchId,
        productId: d.productId,
        quantity: nextQty,
        batchNumber: d.batchNumber ?? null,
        expiryDate: d.expiryDate ? new Date(d.expiryDate) : null,
        rackLocation: d.rackLocation ?? null,
      },
    });

    const movement = await tx.stockMovement.create({
      data: {
        tenantId: auth.tenantId,
        branchId: d.branchId,
        productId: d.productId,
        userId: auth.user.id,
        type: d.type as StockMovementType,
        quantityDelta: delta,
        balanceAfter: nextQty,
        referenceType: "MANUAL_ADJUSTMENT",
        notes: d.notes ?? null,
      },
    });

    return { inv, movement };
  }).catch((err: Error) => ({ error: err.message }));

  if ("error" in result) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }

  const meta = await getRequestClientMeta();
  await logAudit({
    tenantId: auth.tenantId,
    actorId: auth.user.id,
    actorEmail: auth.user.email,
    actorRole: auth.user.role,
    action: "STOCK_ADJUSTED",
    entityType: "InventoryItem",
    entityId: result.inv.id,
    summary: `Stock ${d.type} (${d.quantity}) for ${product.sku} at ${branch.code}`,
    ipAddress: meta.ipAddress,
  });

  return NextResponse.json({ inventoryItem: result.inv, movement: result.movement });
}
