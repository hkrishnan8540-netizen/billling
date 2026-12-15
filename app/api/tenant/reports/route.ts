import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { canAccessBranch, getAllowedBranchIds, requireTenantApi } from "@/lib/auth";

export async function GET(req: NextRequest) {
  const auth = await requireTenantApi("reports:view");
  if (auth.error) return auth.error;

  const { searchParams } = new URL(req.url);
  const branchId = searchParams.get("branchId")?.trim() ?? "";
  const days = Math.min(90, Math.max(7, Number(searchParams.get("days") ?? 30)));

  if (branchId && !canAccessBranch(auth.user, branchId)) {
    return NextResponse.json({ error: "Access denied to requested branch" }, { status: 403 });
  }

  const allowedBranchIds = getAllowedBranchIds(auth.user);
  const branchFilter = branchId
    ? { branchId }
    : allowedBranchIds
      ? { branchId: { in: allowedBranchIds } }
      : {};

  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

  const [invoices, payments, inventoryItems, expenses] = await Promise.all([
    prisma.invoice.findMany({
      where: {
        tenantId: auth.tenantId,
        ...branchFilter,
        issuedAt: { gte: since },
        status: { notIn: ["CANCELLED", "REFUNDED", "QUOTATION"] },
      },
      include: {
        branch: { select: { id: true, name: true, code: true } },
        items: { include: { product: { select: { costPrice: true } } } },
      },
      orderBy: { issuedAt: "asc" },
    }),
    prisma.payment.findMany({
      where: {
        tenantId: auth.tenantId,
        ...branchFilter,
        paidAt: { gte: since },
      },
      select: { amount: true, method: true, paidAt: true },
    }),
    prisma.inventoryItem.findMany({
      where: { tenantId: auth.tenantId, ...branchFilter },
      include: {
        branch: { select: { name: true, code: true } },
        product: { select: { id: true, name: true, sku: true, lowStockThreshold: true, costPrice: true, sellingPrice: true } },
      },
    }),
    prisma.expense.findMany({
      where: {
        tenantId: auth.tenantId,
        ...branchFilter,
        expenseDate: { gte: since },
      },
      select: { category: true, amount: true },
    }),
  ]);

  const totalRevenue = invoices.reduce((s, inv) => s + Number(inv.grandTotal), 0);
  const totalTax = invoices.reduce((s, inv) => s + Number(inv.taxTotal), 0);
  const totalReceivable = invoices.reduce((s, inv) => s + Number(inv.balanceDue), 0);
  const totalCollected = payments.reduce((s, p) => s + Number(p.amount), 0);
  const totalExpenses = expenses.reduce((s, e) => s + Number(e.amount), 0);

  let estimatedCogs = 0;
  for (const inv of invoices) {
    for (const it of inv.items) {
      const unitCost = Number(it.product?.costPrice ?? 0);
      estimatedCogs += unitCost * Number(it.quantity);
    }
  }
  const estimatedNetProfit = Number((totalRevenue - totalTax - estimatedCogs - totalExpenses).toFixed(2));

  const byBranchMap = new Map<string, { branchName: string; revenue: number; count: number }>();
  const byDayMap = new Map<string, number>();
  const byProductMap = new Map<string, { name: string; sku: string; qty: number; revenue: number }>();

  for (const inv of invoices) {
    const bKey = inv.branch.id;
    const bCurr = byBranchMap.get(bKey) ?? { branchName: `${inv.branch.name} (${inv.branch.code})`, revenue: 0, count: 0 };
    bCurr.revenue += Number(inv.grandTotal);
    bCurr.count += 1;
    byBranchMap.set(bKey, bCurr);

    const dayKey = inv.issuedAt.toISOString().slice(0, 10);
    byDayMap.set(dayKey, (byDayMap.get(dayKey) ?? 0) + Number(inv.grandTotal));

    for (const it of inv.items) {
      const pKey = it.sku ?? it.itemName;
      const pCurr = byProductMap.get(pKey) ?? { name: it.itemName, sku: it.sku ?? "-", qty: 0, revenue: 0 };
      pCurr.qty += Number(it.quantity);
      pCurr.revenue += Number(it.lineTotal);
      byProductMap.set(pKey, pCurr);
    }
  }

  const byMethodMap = new Map<string, number>();
  for (const p of payments) {
    byMethodMap.set(p.method, (byMethodMap.get(p.method) ?? 0) + Number(p.amount));
  }

  const byExpenseCatMap = new Map<string, number>();
  for (const e of expenses) {
    byExpenseCatMap.set(e.category, (byExpenseCatMap.get(e.category) ?? 0) + Number(e.amount));
  }

  const lowStockAlerts = inventoryItems
    .filter((i) => Number(i.quantity) <= i.product.lowStockThreshold)
    .map((i) => ({
      productId: i.product.id,
      name: i.product.name,
      sku: i.product.sku,
      branchName: i.branch.name,
      quantity: Number(i.quantity),
      threshold: i.product.lowStockThreshold,
    }));

  const thirtyDaysFromNow = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
  const expiringAlerts = inventoryItems
    .filter((i) => i.expiryDate && i.expiryDate <= thirtyDaysFromNow)
    .map((i) => ({
      productId: i.product.id,
      name: i.product.name,
      sku: i.product.sku,
      branchName: i.branch.name,
      batchNumber: i.batchNumber,
      expiryDate: i.expiryDate,
      quantity: Number(i.quantity),
    }));

  return NextResponse.json({
    summary: {
      invoiceCount: invoices.length,
      totalRevenue: Number(totalRevenue.toFixed(2)),
      totalCollected: Number(totalCollected.toFixed(2)),
      totalTax: Number(totalTax.toFixed(2)),
      totalReceivable: Number(totalReceivable.toFixed(2)),
      totalExpenses: Number(totalExpenses.toFixed(2)),
      estimatedCogs: Number(estimatedCogs.toFixed(2)),
      estimatedNetProfit,
    },
    revenueByBranch: Array.from(byBranchMap.values()),
    revenueByDay: Array.from(byDayMap.entries()).map(([date, revenue]) => ({ date, revenue: Number(revenue.toFixed(2)) })),
    paymentsByMethod: Array.from(byMethodMap.entries()).map(([method, amount]) => ({ method, amount: Number(amount.toFixed(2)) })),
    expensesByCategory: Array.from(byExpenseCatMap.entries()).map(([category, amount]) => ({ category, amount: Number(amount.toFixed(2)) })),
    topProducts: Array.from(byProductMap.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 8),
    lowStockAlerts,
    expiringAlerts,
  });
}
