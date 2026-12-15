import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { InvoiceStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { canAccessBranch, getRequestClientMeta, hasPermission, requireTenantApi } from "@/lib/auth";
import { enforceSubscriptionLimit, recordUsageEvent } from "@/lib/subscription";
import { logAudit } from "@/lib/audit";

const patchInvoiceSchema = z.object({
  action: z.enum(["UPDATE_KOT", "REFUND", "CANCEL", "CONVERT_QUOTATION"]),
  kotStatus: z.enum(["PENDING", "PREPARING", "SERVED"]).optional(),
});

export async function GET(_req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = await requireTenantApi();
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const invoice = await prisma.invoice.findFirst({
    where: { id, tenantId: auth.tenantId },
    include: {
      tenant: {
        select: {
          name: true,
          legalName: true,
          taxId: true,
          address: true,
          phone: true,
          email: true,
          currency: true,
          printingPreference: true,
          receiptFooter: true,
        },
      },
      shop: true,
      branch: true,
      customer: true,
      createdBy: { select: { fullName: true, email: true } },
      items: true,
      payments: { orderBy: { paidAt: "desc" } },
    },
  });

  if (!invoice) {
    return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
  }
  if (!canAccessBranch(auth.user, invoice.branchId)) {
    return NextResponse.json({ error: "Access denied to this branch invoice" }, { status: 403 });
  }

  return NextResponse.json({ invoice });
}

export async function PATCH(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = await requireTenantApi(undefined, { write: true });
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const invoice = await prisma.invoice.findFirst({
    where: { id, tenantId: auth.tenantId },
    include: { items: true, shop: true, branch: true },
  });

  if (!invoice) {
    return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
  }
  if (!canAccessBranch(auth.user, invoice.branchId)) {
    return NextResponse.json({ error: "Access denied to this branch invoice" }, { status: 403 });
  }

  const body = await req.json();
  const parsed = patchInvoiceSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid invoice action" }, { status: 400 });
  }

  const d = parsed.data;
  const meta = await getRequestClientMeta();

  if (d.action === "UPDATE_KOT") {
    if (!hasPermission(auth.user, "billing:create")) {
      return NextResponse.json({ error: "Missing permission billing:create" }, { status: 403 });
    }
    const updated = await prisma.invoice.update({
      where: { id },
      data: { kotStatus: d.kotStatus ?? "SERVED" },
    });
    return NextResponse.json({ invoice: updated });
  }

  if (d.action === "CONVERT_QUOTATION") {
    if (!hasPermission(auth.user, "billing:create")) {
      return NextResponse.json({ error: "Missing permission billing:create" }, { status: 403 });
    }
    if (invoice.status !== "QUOTATION") {
      return NextResponse.json({ error: "Only quotations can be converted" }, { status: 400 });
    }
    const limitCheck = await enforceSubscriptionLimit(auth.tenantId, "invoices", 1);
    if (!limitCheck.allowed) {
      return NextResponse.json({ error: limitCheck.reason, code: "SUBSCRIPTION_LIMIT_REACHED" }, { status: 403 });
    }

    const newNumber = `${invoice.shop.invoicePrefix}-${invoice.branch.code}-${Date.now().toString(36).toUpperCase()}`;
    const converted = await prisma.$transaction(async (tx) => {
      for (const item of invoice.items) {
        if (!item.productId) continue;
        const inv = await tx.inventoryItem.findUnique({
          where: { branchId_productId: { branchId: invoice.branchId, productId: item.productId } },
        });
        if (inv && invoice.sectorCode !== "SERVICES" && invoice.sectorCode !== "RESTAURANT") {
          if (Number(inv.quantity) < Number(item.quantity)) {
            throw new Error(`Insufficient stock to convert ${item.itemName}`);
          }
          const nextQty = Number(inv.quantity) - Number(item.quantity);
          await tx.inventoryItem.update({ where: { id: inv.id }, data: { quantity: nextQty } });
          await tx.stockMovement.create({
            data: {
              tenantId: auth.tenantId,
              branchId: invoice.branchId,
              productId: item.productId,
              userId: auth.user.id,
              type: "SALE",
              quantityDelta: -Number(item.quantity),
              balanceAfter: nextQty,
              referenceType: "INVOICE",
              referenceId: invoice.id,
              notes: `Converted from quotation ${invoice.invoiceNumber}`,
            },
          });
        }
      }

      if (invoice.customerId && Number(invoice.balanceDue) > 0) {
        await tx.customer.update({
          where: { id: invoice.customerId },
          data: { outstandingBalance: { increment: invoice.balanceDue } },
        });
      }

      return tx.invoice.update({
        where: { id },
        data: {
          invoiceNumber: newNumber,
          status: InvoiceStatus.ISSUED,
          issuedAt: new Date(),
        },
      });
    }).catch((err: Error) => ({ error: err.message }));

    if ("error" in converted) {
      return NextResponse.json({ error: converted.error }, { status: 400 });
    }

    await recordUsageEvent(auth.tenantId, "invoices", 1, `invoice:${converted.id}`, {
      convertedFrom: invoice.invoiceNumber,
    });
    await logAudit({
      tenantId: auth.tenantId,
      actorId: auth.user.id,
      actorEmail: auth.user.email,
      actorRole: auth.user.role,
      action: "QUOTATION_CONVERTED",
      entityType: "Invoice",
      entityId: converted.id,
      summary: `Converted quotation ${invoice.invoiceNumber} to invoice ${converted.invoiceNumber}`,
      ipAddress: meta.ipAddress,
    });

    return NextResponse.json({ invoice: converted });
  }

  if (!hasPermission(auth.user, "billing:refund")) {
    return NextResponse.json({ error: "Missing permission billing:refund" }, { status: 403 });
  }

  if (invoice.status === "CANCELLED" || invoice.status === "REFUNDED") {
    return NextResponse.json({ error: `Invoice is already ${invoice.status.toLowerCase()}` }, { status: 400 });
  }

  const nextStatus = d.action === "REFUND" ? InvoiceStatus.REFUNDED : InvoiceStatus.CANCELLED;
  const creditNoteNumber =
    d.action === "REFUND" ? `CN-${invoice.invoiceNumber}` : null;

  const updated = await prisma.$transaction(async (tx) => {
    const inv = await tx.invoice.update({
      where: { id },
      data: {
        status: nextStatus,
        balanceDue: 0,
        ...(creditNoteNumber && { creditNoteNumber }),
      },
    });

    if (invoice.status !== "QUOTATION") {
      for (const item of invoice.items) {
        if (!item.productId) continue;
        const stock = await tx.inventoryItem.findUnique({
          where: { branchId_productId: { branchId: invoice.branchId, productId: item.productId } },
        });
        if (stock) {
          const nextQty = Number(stock.quantity) + Number(item.quantity);
          await tx.inventoryItem.update({
            where: { id: stock.id },
            data: { quantity: nextQty },
          });
          await tx.stockMovement.create({
            data: {
              tenantId: auth.tenantId,
              branchId: invoice.branchId,
              productId: item.productId,
              userId: auth.user.id,
              type: "RETURN",
              quantityDelta: item.quantity,
              balanceAfter: nextQty,
              referenceType: "INVOICE_REVERSAL",
              referenceId: invoice.id,
              notes: `${nextStatus} ${invoice.invoiceNumber}`,
            },
          });
        }
      }

      if (invoice.customerId && Number(invoice.balanceDue) > 0) {
        await tx.customer.update({
          where: { id: invoice.customerId },
          data: { outstandingBalance: { decrement: invoice.balanceDue } },
        });
      }
    }

    return inv;
  });

  await logAudit({
    tenantId: auth.tenantId,
    actorId: auth.user.id,
    actorEmail: auth.user.email,
    actorRole: auth.user.role,
    action: `INVOICE_${nextStatus}`,
    entityType: "Invoice",
    entityId: id,
    summary: `${nextStatus} ${invoice.invoiceNumber}${creditNoteNumber ? ` (Credit Note ${creditNoteNumber})` : ""}`,
    ipAddress: meta.ipAddress,
  });

  return NextResponse.json({ invoice: updated });
}
