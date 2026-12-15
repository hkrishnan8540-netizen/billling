import { NextRequest, NextResponse } from "next/server";
import { InvoiceStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { canAccessBranch, getRequestClientMeta, requireTenantApi } from "@/lib/auth";
import { recordPaymentSchema } from "@/lib/validation";
import { logAudit } from "@/lib/audit";

export async function POST(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = await requireTenantApi("billing:create", { write: true });
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const invoice = await prisma.invoice.findFirst({ where: { id, tenantId: auth.tenantId } });
  if (!invoice) {
    return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
  }
  if (!canAccessBranch(auth.user, invoice.branchId)) {
    return NextResponse.json({ error: "Access denied to this branch invoice" }, { status: 403 });
  }
  if (invoice.status === "CANCELLED" || invoice.status === "REFUNDED") {
    return NextResponse.json({ error: "Cannot record payment on cancelled/refunded invoice" }, { status: 400 });
  }

  const body = await req.json();
  const parsed = recordPaymentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid payment" }, { status: 400 });
  }

  const d = parsed.data;
  const due = Number(invoice.balanceDue);
  if (due <= 0) {
    return NextResponse.json({ error: "Invoice is already fully paid" }, { status: 400 });
  }

  const applyAmount = Math.min(due, d.amount);
  const newPaid = Number((Number(invoice.amountPaid) + applyAmount).toFixed(2));
  const newBalance = Number(Math.max(0, Number(invoice.grandTotal) - newPaid).toFixed(2));
  const nextStatus = newBalance <= 0 ? InvoiceStatus.PAID : InvoiceStatus.PARTIALLY_PAID;

  const result = await prisma.$transaction(async (tx) => {
    const payment = await tx.payment.create({
      data: {
        tenantId: auth.tenantId,
        branchId: invoice.branchId,
        invoiceId: invoice.id,
        recordedById: auth.user.id,
        amount: applyAmount,
        method: d.method,
        reference: d.reference ?? null,
        notes: d.notes ?? null,
      },
    });

    const updatedInvoice = await tx.invoice.update({
      where: { id: invoice.id },
      data: {
        amountPaid: newPaid,
        balanceDue: newBalance,
        status: nextStatus,
      },
    });

    if (invoice.customerId) {
      await tx.customer.update({
        where: { id: invoice.customerId },
        data: { outstandingBalance: { decrement: applyAmount } },
      });
    }

    return { payment, updatedInvoice };
  });

  const meta = await getRequestClientMeta();
  await logAudit({
    tenantId: auth.tenantId,
    actorId: auth.user.id,
    actorEmail: auth.user.email,
    actorRole: auth.user.role,
    action: "PAYMENT_RECORDED",
    entityType: "Payment",
    entityId: result.payment.id,
    summary: `Recorded ${applyAmount} (${d.method}) for invoice ${invoice.invoiceNumber}`,
    ipAddress: meta.ipAddress,
  });

  return NextResponse.json(result, { status: 201 });
}
