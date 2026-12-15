import { NextRequest, NextResponse } from "next/server";
import { InvoiceStatus, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { canAccessBranch, getAllowedBranchIds, getRequestClientMeta, requireTenantApi } from "@/lib/auth";
import { createInvoiceSchema } from "@/lib/validation";
import { enforceSubscriptionLimit, getTenantUsageSummary, recordUsageEvent } from "@/lib/subscription";
import { logAudit } from "@/lib/audit";

export async function GET(req: NextRequest) {
  const auth = await requireTenantApi();
  if (auth.error) return auth.error;

  const { searchParams } = new URL(req.url);
  const search = searchParams.get("search")?.trim() ?? "";
  const status = searchParams.get("status")?.trim() ?? "";
  const branchId = searchParams.get("branchId")?.trim() ?? "";
  const sectorCode = searchParams.get("sectorCode")?.trim() ?? "";
  const page = Math.max(1, Number(searchParams.get("page") ?? 1));
  const pageSize = Math.min(50, Math.max(5, Number(searchParams.get("pageSize") ?? 15)));

  if (branchId && !canAccessBranch(auth.user, branchId)) {
    return NextResponse.json({ error: "Access denied to requested branch" }, { status: 403 });
  }

  const allowedBranchIds = getAllowedBranchIds(auth.user);
  const where = {
    tenantId: auth.tenantId,
    ...(branchId ? { branchId } : allowedBranchIds ? { branchId: { in: allowedBranchIds } } : {}),
    ...(status ? { status: status as InvoiceStatus } : {}),
    ...(sectorCode ? { sectorCode } : {}),
    ...(search
      ? {
          OR: [
            { invoiceNumber: { contains: search, mode: "insensitive" as const } },
            { customer: { name: { contains: search, mode: "insensitive" as const } } },
          ],
        }
      : {}),
  };

  const [total, invoices] = await Promise.all([
    prisma.invoice.count({ where }),
    prisma.invoice.findMany({
      where,
      include: {
        shop: { select: { id: true, name: true } },
        branch: { select: { id: true, name: true, code: true } },
        customer: { select: { id: true, name: true, phone: true, customerType: true } },
        createdBy: { select: { id: true, fullName: true } },
        _count: { select: { items: true, payments: true } },
      },
      orderBy: { issuedAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);

  return NextResponse.json({
    invoices,
    pagination: { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) },
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireTenantApi("billing:create", { write: true });
  if (auth.error) return auth.error;

  const body = await req.json();
  const parsed = createInvoiceSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid invoice data" }, { status: 400 });
  }

  const d = parsed.data;
  const limitCheck = d.isQuotation
    ? { allowed: true as const, isOverage: false, overageRate: 0 }
    : await enforceSubscriptionLimit(auth.tenantId, "invoices", 1);

  if (!limitCheck.allowed) {
    return NextResponse.json({ error: limitCheck.reason, code: "SUBSCRIPTION_LIMIT_REACHED" }, { status: 403 });
  }

  if (!canAccessBranch(auth.user, d.branchId)) {
    return NextResponse.json({ error: "Access denied to selected branch" }, { status: 403 });
  }

  const branch = await prisma.branch.findFirst({
    where: { id: d.branchId, tenantId: auth.tenantId, isActive: true },
    include: { shop: true },
  });
  if (!branch || !branch.shop.isActive) {
    return NextResponse.json({ error: "Branch or shop is invalid or inactive" }, { status: 404 });
  }

  if (d.customerId) {
    const cust = await prisma.customer.findFirst({ where: { id: d.customerId, tenantId: auth.tenantId } });
    if (!cust) {
      return NextResponse.json({ error: "Customer not found in your organization" }, { status: 404 });
    }
  }

  const paymentList =
    d.payments && d.payments.length > 0
      ? d.payments
      : d.payment && d.payment.amount > 0
        ? [d.payment]
        : [];

  const result = await prisma.$transaction(async (tx) => {
    let subtotal = 0;
    let taxTotal = 0;
    let itemDiscountTotal = 0;

    const preparedItems: Array<{
      productId: string | null;
      itemName: string;
      sku: string | null;
      quantity: number;
      unit: string;
      unitPrice: number;
      discountAmount: number;
      taxRate: number;
      taxAmount: number;
      lineTotal: number;
      size: string | null;
      color: string | null;
      variant: string | null;
      serialNumber: string | null;
      warrantyMonths: number | null;
      batchNumber: string | null;
      expiryDate: Date | null;
      notes: string | null;
    }> = [];

    for (const item of d.items) {
      let unitPrice = item.unitPrice;
      const taxRate = item.taxRate;
      let itemName = item.itemName;
      let sku = item.sku ?? null;
      let unit = item.unit;
      let size = item.size ?? null;
      let color = item.color ?? null;
      let variant = item.variant ?? null;
      let batchNumber = item.batchNumber ?? null;
      let expiryDate: Date | null = item.expiryDate ? new Date(item.expiryDate) : null;
      let warrantyMonths = item.warrantyMonths ?? null;

      if (item.productId) {
        const prod = await tx.product.findFirst({
          where: { id: item.productId, tenantId: auth.tenantId, isActive: true },
        });
        if (!prod) {
          throw new Error(`Product not found or inactive (${item.itemName})`);
        }
        itemName = prod.name;
        sku = prod.sku;
        unit = prod.unit;
        size = size ?? prod.size;
        color = color ?? prod.color;
        variant = variant ?? prod.variant;
        batchNumber = batchNumber ?? prod.batchNumber;
        expiryDate = expiryDate ?? prod.expiryDate;
        warrantyMonths = warrantyMonths ?? prod.warrantyMonths;

        if (
          d.sectorCode === "WHOLESALE" &&
          prod.wholesalePrice &&
          prod.minWholesaleQty &&
          item.quantity >= prod.minWholesaleQty
        ) {
          unitPrice = Number(prod.wholesalePrice);
        }

        if (!d.isQuotation) {
          const inv = await tx.inventoryItem.findUnique({
            where: { branchId_productId: { branchId: branch.id, productId: prod.id } },
          });
          const shouldEnforceStock = d.sectorCode !== "SERVICES" && d.sectorCode !== "RESTAURANT";
          if (inv) {
            const currentQty = Number(inv.quantity);
            if (shouldEnforceStock && currentQty < item.quantity) {
              throw new Error(`Insufficient stock for ${prod.name}: ${currentQty} available`);
            }
            const nextQty = Math.max(0, currentQty - item.quantity);
            await tx.inventoryItem.update({
              where: { id: inv.id },
              data: { quantity: nextQty },
            });
            await tx.stockMovement.create({
              data: {
                tenantId: auth.tenantId,
                branchId: branch.id,
                productId: prod.id,
                userId: auth.user.id,
                type: "SALE",
                quantityDelta: -item.quantity,
                balanceAfter: nextQty,
                referenceType: "INVOICE",
                notes: "Sold via POS billing",
              },
            });
          }
        }
      }

      const rawLine = unitPrice * item.quantity;
      const discounted = Math.max(0, rawLine - item.discountAmount);
      const taxAmount = Number(((discounted * taxRate) / 100).toFixed(2));
      const lineTotal = Number((discounted + taxAmount).toFixed(2));

      subtotal += rawLine;
      itemDiscountTotal += item.discountAmount;
      taxTotal += taxAmount;

      preparedItems.push({
        productId: item.productId ?? null,
        itemName,
        sku,
        quantity: item.quantity,
        unit,
        unitPrice,
        discountAmount: item.discountAmount,
        taxRate,
        taxAmount,
        lineTotal,
        size,
        color,
        variant,
        serialNumber: item.serialNumber ?? null,
        warrantyMonths,
        batchNumber,
        expiryDate,
        notes: item.notes ?? null,
      });
    }

    const totalDiscount = Number((itemDiscountTotal + d.discountTotal).toFixed(2));
    const grandTotal = Number(
      Math.max(0, subtotal - totalDiscount + taxTotal + d.serviceCharge).toFixed(2)
    );

    const requestedPaid = d.isQuotation
      ? 0
      : paymentList.reduce((sum, p) => sum + Number(p.amount), 0);
    const paidAmount = Math.min(grandTotal, Number(requestedPaid.toFixed(2)));
    const balanceDue = Number(Math.max(0, grandTotal - paidAmount).toFixed(2));

    let status: InvoiceStatus = d.isQuotation ? InvoiceStatus.QUOTATION : InvoiceStatus.ISSUED;
    if (!d.isQuotation) {
      if (balanceDue <= 0) status = InvoiceStatus.PAID;
      else if (paidAmount > 0) status = InvoiceStatus.PARTIALLY_PAID;
    }

    if (!d.isQuotation && d.customerId && balanceDue > 0) {
      const cust = await tx.customer.findUnique({ where: { id: d.customerId } });
      if (cust && Number(cust.creditLimit) > 0) {
        const projected = Number(cust.outstandingBalance) + balanceDue;
        if (projected > Number(cust.creditLimit)) {
          throw new Error(
            `Credit limit exceeded for ${cust.name} (Limit: ${cust.creditLimit}, Projected Due: ${projected.toFixed(2)})`
          );
        }
      }
      if (cust) {
        await tx.customer.update({
          where: { id: cust.id },
          data: {
            outstandingBalance: { increment: balanceDue },
            loyaltyPoints: { increment: Math.floor(grandTotal / 100) },
          },
        });
      }
    } else if (!d.isQuotation && d.customerId) {
      await tx.customer.update({
        where: { id: d.customerId },
        data: { loyaltyPoints: { increment: Math.floor(grandTotal / 100) } },
      });
    }

    const prefix = d.isQuotation ? `QT-${branch.shop.invoicePrefix}` : branch.shop.invoicePrefix;
    const invoiceNumber = `${prefix}-${branch.code}-${Date.now().toString(36).toUpperCase()}`;

    const invoice = await tx.invoice.create({
      data: {
        tenantId: auth.tenantId,
        shopId: branch.shopId,
        branchId: branch.id,
        customerId: d.customerId ?? null,
        createdById: auth.user.id,
        invoiceNumber,
        sectorCode: d.sectorCode,
        status,
        subtotal: Number(subtotal.toFixed(2)),
        discountTotal: totalDiscount,
        taxTotal: Number(taxTotal.toFixed(2)),
        serviceCharge: d.serviceCharge,
        grandTotal,
        amountPaid: paidAmount,
        balanceDue,
        dueDate: d.dueDate ? new Date(d.dueDate) : null,
        notes: d.notes ?? null,
        orderType: d.orderType ?? null,
        tableNumber: d.tableNumber ?? null,
        kotStatus: d.kotStatus ?? null,
        doctorName: d.doctorName ?? null,
        prescriptionRef: d.prescriptionRef ?? null,
        sectorDataJson: (d.sectorData ?? undefined) as Prisma.InputJsonValue | undefined,
        items: { create: preparedItems },
      },
      include: {
        items: true,
        branch: { select: { name: true, code: true } },
        shop: { select: { name: true } },
        customer: { select: { name: true, phone: true } },
      },
    });

    if (!d.isQuotation && paidAmount > 0) {
      let remainingCap = paidAmount;
      for (const p of paymentList) {
        if (remainingCap <= 0) break;
        const apply = Math.min(remainingCap, p.amount);
        remainingCap = Number((remainingCap - apply).toFixed(2));
        await tx.payment.create({
          data: {
            tenantId: auth.tenantId,
            branchId: branch.id,
            invoiceId: invoice.id,
            recordedById: auth.user.id,
            amount: apply,
            method: p.method,
            reference: p.reference ?? null,
            notes: p.notes ?? null,
          },
        });
      }
    }

    return invoice;
  }).catch((err: Error) => ({ error: err.message }));

  if ("error" in result) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }

  if (!d.isQuotation) {
    await recordUsageEvent(auth.tenantId, "invoices", 1, `invoice:${result.id}`, {
      invoiceNumber: result.invoiceNumber,
    });
  }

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
    action: d.isQuotation ? "QUOTATION_CREATED" : "INVOICE_CREATED",
    entityType: "Invoice",
    entityId: result.id,
    summary: `${d.isQuotation ? "Created quotation" : "Issued invoice"} ${result.invoiceNumber} for ${result.grandTotal} (${result.sectorCode})`,
    ipAddress: meta.ipAddress,
  });

  return NextResponse.json({ invoice: result, overageApplied: limitCheck.isOverage }, { status: 201 });
}
