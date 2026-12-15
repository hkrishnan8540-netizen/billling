import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { canAccessBranch, getAllowedBranchIds, getRequestClientMeta, requireTenantApi } from "@/lib/auth";
import { productSchema } from "@/lib/validation";
import { enforceSubscriptionLimit, getTenantUsageSummary, recordUsageEvent } from "@/lib/subscription";
import { logAudit } from "@/lib/audit";

export async function GET(req: NextRequest) {
  const auth = await requireTenantApi();
  if (auth.error) return auth.error;

  const { searchParams } = new URL(req.url);
  const search = searchParams.get("search")?.trim() ?? "";
  const sectorCode = searchParams.get("sectorCode")?.trim() ?? "";
  const category = searchParams.get("category")?.trim() ?? "";
  const branchId = searchParams.get("branchId")?.trim() ?? "";
  const page = Math.max(1, Number(searchParams.get("page") ?? 1));
  const pageSize = Math.min(100, Math.max(5, Number(searchParams.get("pageSize") ?? 25)));

  if (branchId && !canAccessBranch(auth.user, branchId)) {
    return NextResponse.json({ error: "Access denied to requested branch" }, { status: 403 });
  }

  const allowedBranchIds = getAllowedBranchIds(auth.user);

  const where = {
    tenantId: auth.tenantId,
    ...(sectorCode ? { sectorCode } : {}),
    ...(category ? { category } : {}),
    ...(search
      ? {
          OR: [
            { name: { contains: search, mode: "insensitive" as const } },
            { sku: { contains: search, mode: "insensitive" as const } },
            { barcode: { contains: search, mode: "insensitive" as const } },
          ],
        }
      : {}),
  };

  const [total, products] = await Promise.all([
    prisma.product.count({ where }),
    prisma.product.findMany({
      where,
      include: {
        inventoryItems: {
          where: branchId
            ? { branchId }
            : allowedBranchIds
              ? { branchId: { in: allowedBranchIds } }
              : undefined,
          include: { branch: { select: { id: true, name: true, code: true } } },
        },
      },
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);

  return NextResponse.json({
    products,
    pagination: { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) },
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireTenantApi("products:manage", { write: true });
  if (auth.error) return auth.error;

  const limitCheck = await enforceSubscriptionLimit(auth.tenantId, "products", 1);
  if (!limitCheck.allowed) {
    return NextResponse.json({ error: limitCheck.reason, code: "SUBSCRIPTION_LIMIT_REACHED" }, { status: 403 });
  }

  const body = await req.json();
  const parsed = productSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid product data" }, { status: 400 });
  }

  const data = parsed.data;
  const duplicate = await prisma.product.findUnique({
    where: { tenantId_sku: { tenantId: auth.tenantId, sku: data.sku } },
  });
  if (duplicate) {
    return NextResponse.json({ error: `Product SKU ${data.sku} already exists` }, { status: 409 });
  }

  if (data.initialBranchId && !canAccessBranch(auth.user, data.initialBranchId)) {
    return NextResponse.json({ error: "Access denied to selected branch" }, { status: 403 });
  }

  const allowedBranchIds = getAllowedBranchIds(auth.user);
  const branches = await prisma.branch.findMany({
    where: {
      tenantId: auth.tenantId,
      isActive: true,
      ...(allowedBranchIds ? { id: { in: allowedBranchIds } } : {}),
    },
    select: { id: true },
  });

  const product = await prisma.$transaction(async (tx) => {
    const prod = await tx.product.create({
      data: {
        tenantId: auth.tenantId,
        shopId: data.shopId ?? null,
        sectorCode: data.sectorCode,
        name: data.name,
        sku: data.sku,
        barcode: data.barcode ?? null,
        category: data.category,
        unit: data.unit,
        size: data.size ?? null,
        color: data.color ?? null,
        variant: data.variant ?? null,
        costPrice: data.costPrice,
        sellingPrice: data.sellingPrice,
        wholesalePrice: data.wholesalePrice ?? null,
        minWholesaleQty: data.minWholesaleQty ?? null,
        taxRate: data.taxRate,
        lowStockThreshold: data.lowStockThreshold,
        isActive: data.isActive,
        trackBatchExpiry: data.trackBatchExpiry,
        batchNumber: data.batchNumber ?? null,
        expiryDate: data.expiryDate ? new Date(data.expiryDate) : null,
        requiresPrescription: data.requiresPrescription,
        trackSerial: data.trackSerial,
        warrantyMonths: data.warrantyMonths ?? null,
        sectorAttributesJson: (data.sectorAttributes ?? undefined) as Prisma.InputJsonValue | undefined,
      },
    });

    for (const br of branches) {
      const qty =
        data.initialBranchId === br.id && data.initialStockQty ? data.initialStockQty : 0;
      await tx.inventoryItem.create({
        data: {
          tenantId: auth.tenantId,
          branchId: br.id,
          productId: prod.id,
          quantity: qty,
          batchNumber: data.batchNumber ?? null,
          expiryDate: data.expiryDate ? new Date(data.expiryDate) : null,
        },
      });
      if (qty > 0) {
        await tx.stockMovement.create({
          data: {
            tenantId: auth.tenantId,
            branchId: br.id,
            productId: prod.id,
            userId: auth.user.id,
            type: "IN",
            quantityDelta: qty,
            balanceAfter: qty,
            referenceType: "OPENING_STOCK",
            notes: "Initial stock on product creation",
          },
        });
      }
    }

    return prod;
  });

  await recordUsageEvent(auth.tenantId, "products", 1, `product:${product.id}`, {
    sku: product.sku,
    name: product.name,
  });

  if (limitCheck.isOverage) {
    const usage = await getTenantUsageSummary(auth.tenantId);
    await prisma.tenantSubscription.updateMany({
      where: { tenantId: auth.tenantId },
      data: { overageAmount: usage.estimatedOverageAmount },
    });
  }

  const meta = await getRequestClientMeta();
  await logAudit({
    tenantId: auth.tenantId,
    actorId: auth.user.id,
    actorEmail: auth.user.email,
    actorRole: auth.user.role,
    action: "PRODUCT_CREATED",
    entityType: "Product",
    entityId: product.id,
    summary: `Created product ${product.name} (${product.sku})`,
    ipAddress: meta.ipAddress,
  });

  return NextResponse.json({ product, overageApplied: limitCheck.isOverage }, { status: 201 });
}
