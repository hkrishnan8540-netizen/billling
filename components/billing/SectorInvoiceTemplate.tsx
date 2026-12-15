"use client";

import React from "react";
import { Badge, statusTone } from "@/components/ui/Badge";
import { formatCurrency } from "@/lib/constants";

export interface SectorInvoiceItemDetail {
  id: string;
  itemName: string;
  sku: string | null;
  quantity: string;
  unit: string;
  unitPrice: string;
  discountAmount?: string;
  taxRate: string;
  taxAmount: string;
  lineTotal: string;
  size: string | null;
  color: string | null;
  variant?: string | null;
  serialNumber: string | null;
  warrantyMonths: number | null;
  batchNumber: string | null;
  expiryDate?: string | null;
  notes?: string | null;
}

export interface SectorInvoiceDetail {
  id: string;
  invoiceNumber: string;
  creditNoteNumber: string | null;
  sectorCode: string;
  status: string;
  subtotal: string;
  discountTotal?: string;
  taxTotal: string;
  serviceCharge: string;
  grandTotal: string;
  amountPaid: string;
  balanceDue: string;
  dueDate?: string | null;
  notes?: string | null;
  orderType: string | null;
  tableNumber: string | null;
  kotStatus: string | null;
  doctorName: string | null;
  prescriptionRef: string | null;
  sectorDataJson?: Record<string, unknown> | null;
  issuedAt: string;
  tenant: {
    name: string;
    legalName: string | null;
    taxId: string | null;
    address: string | null;
    phone: string | null;
    email?: string | null;
    currency: string;
    printingPreference?: string;
    receiptFooter?: string | null;
  };
  shop: { id: string; name: string; taxNumber?: string | null };
  branch: { id: string; name: string; code: string; address?: string | null; phone?: string | null };
  customer: {
    id: string;
    name: string;
    phone: string | null;
    email?: string | null;
    address?: string | null;
    taxId?: string | null;
    customerType?: string;
  } | null;
  createdBy: { fullName: string } | null;
  items: SectorInvoiceItemDetail[];
  payments: Array<{
    id: string;
    amount: string;
    method: string;
    reference: string | null;
    paidAt: string;
  }>;
}

function strVal(obj: Record<string, unknown> | null | undefined, key: string): string | null {
  if (!obj) return null;
  const v = obj[key];
  if (v === undefined || v === null || v === "") return null;
  return String(v);
}

function amountToWords(amount: number, currency: string): string {
  const rounded = Math.round((Number.isFinite(amount) ? amount : 0) * 100);
  const whole = Math.floor(rounded / 100);
  const paise = rounded % 100;

  const ones = [
    "",
    "One",
    "Two",
    "Three",
    "Four",
    "Five",
    "Six",
    "Seven",
    "Eight",
    "Nine",
    "Ten",
    "Eleven",
    "Twelve",
    "Thirteen",
    "Fourteen",
    "Fifteen",
    "Sixteen",
    "Seventeen",
    "Eighteen",
    "Nineteen",
  ];
  const tens = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

  const twoDigits = (n: number): string => {
    if (n === 0) return "";
    if (n < 20) return ones[n];
    return `${tens[Math.floor(n / 10)]}${n % 10 ? ` ${ones[n % 10]}` : ""}`.trim();
  };

  const threeDigits = (n: number): string => {
    const h = Math.floor(n / 100);
    const rem = n % 100;
    if (h && rem) return `${ones[h]} Hundred ${twoDigits(rem)}`;
    if (h) return `${ones[h]} Hundred`;
    return twoDigits(rem);
  };

  const convertIndian = (n: number): string => {
    if (n === 0) return "Zero";
    const crore = Math.floor(n / 10000000);
    const lakh = Math.floor((n % 10000000) / 100000);
    const thousand = Math.floor((n % 100000) / 1000);
    const rest = n % 1000;
    const parts: string[] = [];
    if (crore) parts.push(`${twoDigits(crore)} Crore`);
    if (lakh) parts.push(`${twoDigits(lakh)} Lakh`);
    if (thousand) parts.push(`${twoDigits(thousand)} Thousand`);
    if (rest) parts.push(threeDigits(rest));
    return parts.join(" ").trim();
  };

  const mainUnit = currency === "INR" ? "Rupees" : currency;
  const subUnit = currency === "INR" ? "Paise" : "Cents";
  const wholeWords = convertIndian(whole);
  if (paise > 0) {
    return `${mainUnit} ${wholeWords} and ${twoDigits(paise)} ${subUnit} Only`;
  }
  return `${mainUnit} ${wholeWords} Only`;
}

function getSectorTheme(inv: SectorInvoiceDetail) {
  const isLodge =
    inv.sectorCode === "RESTAURANT" &&
    (inv.orderType === "ROOM_STAY" ||
      inv.orderType === "ROOM_SERVICE" ||
      Boolean(strVal(inv.sectorDataJson, "roomNumber")));

  if (inv.status === "QUOTATION") {
    return {
      title: inv.sectorCode === "SERVICES" ? "ENGAGEMENT QUOTATION" : "PROFORMA QUOTATION",
      subtitle: "Estimate / Commercial Proposal",
      monogramBg: "from-indigo-600 to-blue-700",
      accentBar: "bg-indigo-600",
      pillClass: "bg-indigo-50 text-indigo-800 border-indigo-200",
      isLodge,
    };
  }

  switch (inv.sectorCode) {
    case "PHARMACY":
      return {
        title: "MEDICAL TAX INVOICE",
        subtitle: "Pharmacy & Healthcare Dispensing Bill",
        monogramBg: "from-emerald-600 to-teal-700",
        accentBar: "bg-emerald-600",
        pillClass: "bg-emerald-50 text-emerald-800 border-emerald-200",
        isLodge: false,
      };
    case "RESTAURANT":
      return {
        title: isLodge ? "HOTEL & LODGE FOLIO" : "RESTAURANT TAX INVOICE",
        subtitle: isLodge ? "Room Stay & Hospitality Tax Invoice" : "Hospitality Guest Check & GST Bill",
        monogramBg: "from-amber-600 to-orange-600",
        accentBar: "bg-amber-600",
        pillClass: "bg-amber-50 text-amber-800 border-amber-200",
        isLodge,
      };
    case "ELECTRONICS":
      return {
        title: "TAX INVOICE & WARRANTY",
        subtitle: "Electronics, Serials & Service Certificate",
        monogramBg: "from-sky-600 to-blue-700",
        accentBar: "bg-sky-600",
        pillClass: "bg-sky-50 text-sky-800 border-sky-200",
        isLodge: false,
      };
    case "WHOLESALE":
      return {
        title: "B2B TAX INVOICE",
        subtitle: "Wholesale Supply & Dispatch Challan",
        monogramBg: "from-slate-800 to-slate-950",
        accentBar: "bg-slate-900",
        pillClass: "bg-slate-100 text-slate-800 border-slate-300",
        isLodge: false,
      };
    case "SERVICES":
      return {
        title: "SERVICES TAX INVOICE",
        subtitle: "Professional Advisory & Engagement Statement",
        monogramBg: "from-violet-600 to-indigo-700",
        accentBar: "bg-violet-600",
        pillClass: "bg-violet-50 text-violet-800 border-violet-200",
        isLodge: false,
      };
    case "TEXTILE":
      return {
        title: "APPAREL TAX INVOICE",
        subtitle: "Textile & Garments Retail Bill",
        monogramBg: "from-rose-600 to-pink-700",
        accentBar: "bg-rose-600",
        pillClass: "bg-rose-50 text-rose-800 border-rose-200",
        isLodge: false,
      };
    case "RETAIL":
    default:
      return {
        title: "TAX INVOICE",
        subtitle: "Retail POS GST Bill",
        monogramBg: "from-blue-600 to-indigo-700",
        accentBar: "bg-blue-600",
        pillClass: "bg-blue-50 text-blue-800 border-blue-200",
        isLodge: false,
      };
  }
}

export function SectorInvoiceTemplate({
  invoice,
  mode,
  currency,
}: {
  invoice: SectorInvoiceDetail;
  mode: "A4" | "THERMAL";
  currency: string;
}) {
  const theme = getSectorTheme(invoice);
  const sd = invoice.sectorDataJson ?? {};
  const serviceCharge = Number(invoice.serviceCharge || 0);
  const discountTotal = Number(invoice.discountTotal || 0);
  const subtotalNum = Number(invoice.subtotal || 0);
  const taxTotalNum = Number(invoice.taxTotal || 0);
  const grandTotalNum = Number(invoice.grandTotal || 0);
  const balanceDueNum = Number(invoice.balanceDue || 0);
  const taxableTotalNum = Math.max(0, subtotalNum - discountTotal);

  const roomNumber = strVal(sd, "roomNumber") ?? (theme.isLodge ? invoice.tableNumber : null);
  const guestName = strVal(sd, "guestName");
  const guestIdProof = strVal(sd, "guestIdProof");
  const checkInDate = strVal(sd, "checkInDate");
  const checkOutDate = strVal(sd, "checkOutDate");
  const nights = strVal(sd, "nights");
  const guestsCount = strVal(sd, "guestsCount");
  const stewardName = strVal(sd, "stewardName");

  const patientAge = strVal(sd, "patientAge");
  const ticketRef = strVal(sd, "ticketRef");
  const technicianName = strVal(sd, "technicianName");
  const poRef = strVal(sd, "poRef");
  const transportRef = strVal(sd, "transportRef");
  const vehicleNo = strVal(sd, "vehicleNo");
  const projectTitle = strVal(sd, "projectTitle");
  const billingPeriod = strVal(sd, "billingPeriod");
  const salesperson = strVal(sd, "salesperson");
  const exchangeDays = strVal(sd, "exchangeDays") ?? "7";
  const counterNo = strVal(sd, "counterNo");

  const brandInitials = invoice.tenant.name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();

  // Compute Tax Breakup grouped by taxRate
  const taxBuckets = new Map<number, { rate: number; taxable: number; tax: number }>();
  for (const it of invoice.items) {
    const rate = Number(it.taxRate || 0);
    const lineRaw = Number(it.unitPrice || 0) * Number(it.quantity || 0);
    const lineDisc = Number(it.discountAmount || 0);
    const taxable = Math.max(0, lineRaw - lineDisc);
    const tax = Number(it.taxAmount || 0);
    const prev = taxBuckets.get(rate) ?? { rate, taxable: 0, tax: 0 };
    taxBuckets.set(rate, {
      rate,
      taxable: Number((prev.taxable + taxable).toFixed(2)),
      tax: Number((prev.tax + tax).toFixed(2)),
    });
  }
  const taxBreakdown = Array.from(taxBuckets.values()).sort((a, b) => a.rate - b.rate);
  const hasItemDiscount = invoice.items.some((i) => Number(i.discountAmount || 0) > 0);

  if (mode === "THERMAL") {
    return (
      <div className="thermal-80mm max-w-[320px] mx-auto border border-slate-300 rounded-xl p-4 bg-white font-mono text-xs space-y-2.5 shadow-sm">
        <div className="text-center border-b border-dashed border-slate-300 pb-2.5">
          <div className="text-sm font-bold uppercase tracking-wide">{invoice.tenant.name}</div>
          <div className="text-[10px] text-slate-600">
            {invoice.shop.name} • {invoice.branch.name}
          </div>
          {invoice.tenant.address && <div className="text-[10px] text-slate-500 mt-0.5">{invoice.tenant.address}</div>}
          {invoice.tenant.phone && <div className="text-[10px] text-slate-500">Tel: {invoice.tenant.phone}</div>}
          {invoice.tenant.taxId && <div className="text-[10px] text-slate-700 font-semibold">GSTIN: {invoice.tenant.taxId}</div>}
          <div className="mt-1.5 inline-block px-2 py-0.5 bg-slate-900 text-white text-[10px] font-bold uppercase tracking-wider">
            {theme.title}
          </div>
        </div>

        <div className="text-[11px] space-y-0.5 border-b border-dashed border-slate-300 pb-2">
          <div className="flex justify-between">
            <span>Invoice #:</span>
            <span className="font-bold">{invoice.invoiceNumber}</span>
          </div>
          <div className="flex justify-between">
            <span>Date:</span>
            <span>{new Date(invoice.issuedAt).toLocaleString()}</span>
          </div>
          <div className="flex justify-between">
            <span>{invoice.sectorCode === "PHARMACY" ? "Patient:" : theme.isLodge ? "Guest:" : "Customer:"}</span>
            <span className="font-semibold">{guestName ?? invoice.customer?.name ?? "Walk-in"}</span>
          </div>
          {invoice.sectorCode === "RESTAURANT" && (
            <>
              {invoice.orderType && (
                <div className="flex justify-between">
                  <span>Mode:</span>
                  <span>{invoice.orderType.replace(/_/g, " ")}</span>
                </div>
              )}
              {roomNumber && (
                <div className="flex justify-between font-bold">
                  <span>Room #:</span>
                  <span>{roomNumber}</span>
                </div>
              )}
              {!roomNumber && invoice.tableNumber && (
                <div className="flex justify-between">
                  <span>Table:</span>
                  <span>
                    {invoice.tableNumber} ({invoice.kotStatus ?? "KOT"})
                  </span>
                </div>
              )}
              {checkInDate && (
                <div className="flex justify-between text-[10px]">
                  <span>Stay:</span>
                  <span>
                    {checkInDate} → {checkOutDate ?? "Open"} {nights ? `(${nights}N)` : ""}
                  </span>
                </div>
              )}
            </>
          )}
          {invoice.sectorCode === "PHARMACY" && (invoice.doctorName || invoice.prescriptionRef) && (
            <div className="text-[10px] pt-0.5">
              {invoice.doctorName && <div>Dr: {invoice.doctorName}</div>}
              {invoice.prescriptionRef && <div>Rx: {invoice.prescriptionRef}</div>}
            </div>
          )}
          {invoice.sectorCode === "ELECTRONICS" && ticketRef && (
            <div className="flex justify-between text-[10px]">
              <span>Job Ref:</span>
              <span>{ticketRef}</span>
            </div>
          )}
          {invoice.sectorCode === "WHOLESALE" && poRef && (
            <div className="flex justify-between text-[10px]">
              <span>PO/Challan:</span>
              <span>{poRef}</span>
            </div>
          )}
        </div>

        <table className="w-full text-[11px]">
          <thead>
            <tr className="border-b border-dashed border-slate-300 text-left">
              <th className="py-1 pr-2">Item</th>
              <th className="py-1 pr-2 text-right">Qty</th>
              <th className="py-1 pl-1 text-right">Amt</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-dotted divide-slate-200">
            {invoice.items.map((it) => (
              <tr key={it.id}>
                <td className="py-1 pr-2">
                  <div className="font-semibold">{it.itemName}</div>
                  <div className="text-[10px] text-slate-500">
                    @{formatCurrency(it.unitPrice, currency)} • GST {it.taxRate}%
                  </div>
                  {it.batchNumber && <div className="text-[10px] text-slate-500">Batch: {it.batchNumber}</div>}
                  {it.serialNumber && <div className="text-[10px] text-slate-500">S/N: {it.serialNumber}</div>}
                  {(it.size || it.color) && (
                    <div className="text-[10px] text-slate-500">
                      {[it.size, it.color].filter(Boolean).join(" / ")}
                    </div>
                  )}
                </td>
                <td className="py-1 pr-2 text-right whitespace-nowrap align-top">
                  {it.quantity} {it.unit}
                </td>
                <td className="py-1 pl-1 text-right font-semibold whitespace-nowrap align-top">
                  {formatCurrency(it.lineTotal, currency)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="border-t border-dashed border-slate-300 pt-2 space-y-0.5 text-[11px] tabular-nums">
          <div className="flex justify-between">
            <span>Subtotal</span>
            <span>{formatCurrency(subtotalNum, currency)}</span>
          </div>
          {discountTotal > 0 && (
            <div className="flex justify-between">
              <span>Discount</span>
              <span>-{formatCurrency(discountTotal, currency)}</span>
            </div>
          )}
          <div className="flex justify-between">
            <span>Tax / GST</span>
            <span>{formatCurrency(taxTotalNum, currency)}</span>
          </div>
          {serviceCharge > 0 && (
            <div className="flex justify-between">
              <span>{theme.isLodge ? "Room/Service Chg" : "Service Charge"}</span>
              <span>{formatCurrency(serviceCharge, currency)}</span>
            </div>
          )}
          <div className="flex justify-between text-sm font-bold border-t border-slate-400 pt-1.5 mt-1">
            <span>GRAND TOTAL</span>
            <span>{formatCurrency(grandTotalNum, currency)}</span>
          </div>
          <div className="flex justify-between text-[10px] text-slate-600">
            <span>Paid / Balance</span>
            <span>
              {formatCurrency(invoice.amountPaid, currency)} / {formatCurrency(balanceDueNum, currency)}
            </span>
          </div>
        </div>

        {invoice.payments.length > 0 && (
          <div className="border-t border-dashed border-slate-300 pt-1.5 text-[10px] text-slate-600">
            {invoice.payments.map((p) => (
              <div key={p.id} className="flex justify-between">
                <span>{p.method}</span>
                <span>{formatCurrency(p.amount, currency)}</span>
              </div>
            ))}
          </div>
        )}

        <div className="border-t border-dashed border-slate-300 pt-2 text-center text-[10px] text-slate-500">
          {invoice.tenant.receiptFooter || "Thank you for your business!"}
        </div>
      </div>
    );
  }

  // EXECUTIVE PROFESSIONAL A4 TAX INVOICE SHEET
  return (
    <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden text-slate-900">
      {/* Top Accent Bar */}
      <div className={`h-2 w-full ${theme.accentBar}`} />

      {/* Masthead */}
      <div className="p-6 sm:p-7 border-b border-slate-200 flex flex-col sm:flex-row justify-between gap-6">
        <div className="flex items-start gap-4">
          <div
            className={`w-12 h-12 rounded-xl bg-gradient-to-br ${theme.monogramBg} text-white font-bold text-base flex items-center justify-center shrink-0 shadow-xs`}
          >
            {brandInitials || "NB"}
          </div>
          <div className="space-y-0.5">
            <h3 className="text-xl font-bold tracking-tight text-slate-900">
              {invoice.tenant.legalName || invoice.tenant.name}
            </h3>
            <div className="text-xs font-semibold text-slate-600">
              {invoice.shop.name} • {invoice.branch.name} ({invoice.branch.code})
            </div>
            {invoice.tenant.address && (
              <div className="text-xs text-slate-500 max-w-sm leading-relaxed">{invoice.tenant.address}</div>
            )}
            <div className="flex flex-wrap gap-x-4 gap-y-0.5 text-[11px] text-slate-600 pt-1 font-mono">
              {invoice.tenant.taxId && (
                <span>
                  <strong className="text-slate-700">GSTIN:</strong> {invoice.tenant.taxId}
                </span>
              )}
              {invoice.tenant.phone && <span>Tel: {invoice.tenant.phone}</span>}
              {invoice.tenant.email && <span>{invoice.tenant.email}</span>}
            </div>
          </div>
        </div>

        <div className="sm:text-right flex flex-col sm:items-end justify-between gap-2">
          <div>
            <div className="text-xl font-extrabold tracking-tight text-slate-900 uppercase">
              {theme.title}
            </div>
            <div className="text-[11px] font-medium text-slate-500">{theme.subtitle}</div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs space-y-1 sm:text-right">
            <div className="flex sm:justify-end items-center gap-2">
              <span className="text-slate-500">Invoice #</span>
              <span className="font-mono font-bold text-slate-900">{invoice.invoiceNumber}</span>
            </div>
            <div className="flex sm:justify-end items-center gap-2 tabular-nums">
              <span className="text-slate-500">Issued:</span>
              <span className="font-medium text-slate-800">
                {new Date(invoice.issuedAt).toLocaleDateString("en-IN", {
                  day: "2-digit",
                  month: "short",
                  year: "numeric",
                })}
              </span>
            </div>
            {invoice.dueDate && (
              <div className="flex sm:justify-end items-center gap-2 tabular-nums">
                <span className="text-slate-500">Due Date:</span>
                <span className="font-semibold text-amber-700">
                  {new Date(invoice.dueDate).toLocaleDateString("en-IN", {
                    day: "2-digit",
                    month: "short",
                    year: "numeric",
                  })}
                </span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            <span className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded border ${theme.pillClass}`}>
              {invoice.sectorCode}
            </span>
            <Badge tone={statusTone(invoice.status)}>{invoice.status}</Badge>
          </div>
          {invoice.creditNoteNumber && (
            <div className="text-xs font-mono text-rose-600 font-semibold">
              Credit Note: {invoice.creditNoteNumber}
            </div>
          )}
        </div>
      </div>

      {/* Billing Party & Sector Metadata Grid */}
      <div className="p-6 sm:px-7 py-5 grid grid-cols-1 md:grid-cols-2 gap-5 border-b border-slate-200 bg-slate-50/40 text-xs">
        {/* Left: Customer / Guest / Patient / Buyer */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-1.5">
          <div className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
            {invoice.sectorCode === "PHARMACY"
              ? "Patient Information"
              : theme.isLodge
                ? "Guest & Billing Party"
                : invoice.sectorCode === "WHOLESALE"
                  ? "B2B Consignee / Buyer"
                  : "Billed To"}
          </div>
          <div className="text-sm font-bold text-slate-900">
            {guestName ?? invoice.customer?.name ?? "Walk-in Customer"}
          </div>
          <div className="space-y-0.5 text-slate-600">
            {invoice.customer?.address && <div>{invoice.customer.address}</div>}
            <div className="flex flex-wrap gap-x-4 gap-y-0.5">
              {invoice.customer?.phone && <span>Phone: {invoice.customer.phone}</span>}
              {invoice.customer?.email && <span>{invoice.customer.email}</span>}
            </div>
            {invoice.customer?.taxId && (
              <div className="font-mono text-slate-800 font-semibold pt-0.5">
                Buyer GSTIN: {invoice.customer.taxId}
              </div>
            )}
            {guestIdProof && (
              <div className="font-mono text-slate-700 pt-0.5">Guest ID Proof: {guestIdProof}</div>
            )}
            {patientAge && <div className="text-slate-700">Patient Age / Notes: {patientAge}</div>}
          </div>
        </div>

        {/* Right: Sector-Specific Details */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2">
          <div className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
            {theme.isLodge ? "Room Stay & Folio Summary" : "Order & Sector Reference"}
          </div>

          {invoice.sectorCode === "RESTAURANT" && (
            <div className="grid grid-cols-2 gap-x-4 gap-y-1.5">
              <div>
                <span className="text-slate-400 block text-[10px] uppercase">Service Mode</span>
                <span className="font-semibold text-slate-900">
                  {(invoice.orderType ?? "DINE_IN").replace(/_/g, " ")}
                </span>
              </div>
              {roomNumber ? (
                <div>
                  <span className="text-slate-400 block text-[10px] uppercase">Room Number</span>
                  <span className="font-bold text-amber-800">{roomNumber}</span>
                </div>
              ) : (
                <div>
                  <span className="text-slate-400 block text-[10px] uppercase">Table / Token</span>
                  <span className="font-semibold text-slate-900">{invoice.tableNumber ?? "Counter"}</span>
                </div>
              )}
              {checkInDate && (
                <div>
                  <span className="text-slate-400 block text-[10px] uppercase">Check-In</span>
                  <span className="font-medium text-slate-800 tabular-nums">{checkInDate}</span>
                </div>
              )}
              {checkOutDate && (
                <div>
                  <span className="text-slate-400 block text-[10px] uppercase">Check-Out</span>
                  <span className="font-medium text-slate-800 tabular-nums">{checkOutDate}</span>
                </div>
              )}
              {nights && (
                <div>
                  <span className="text-slate-400 block text-[10px] uppercase">Duration</span>
                  <span className="font-semibold text-slate-900">{nights} Night(s)</span>
                </div>
              )}
              {guestsCount && (
                <div>
                  <span className="text-slate-400 block text-[10px] uppercase">Guests</span>
                  <span className="font-semibold text-slate-900">{guestsCount}</span>
                </div>
              )}
              {invoice.kotStatus && (
                <div>
                  <span className="text-slate-400 block text-[10px] uppercase">Kitchen KOT</span>
                  <span className="font-semibold text-slate-900">{invoice.kotStatus}</span>
                </div>
              )}
              {stewardName && (
                <div>
                  <span className="text-slate-400 block text-[10px] uppercase">Steward</span>
                  <span className="font-semibold text-slate-900">{stewardName}</span>
                </div>
              )}
            </div>
          )}

          {invoice.sectorCode === "PHARMACY" && (
            <div className="grid grid-cols-2 gap-x-4 gap-y-1.5">
              <div>
                <span className="text-slate-400 block text-[10px] uppercase">Prescribing Doctor</span>
                <span className="font-semibold text-slate-900">{invoice.doctorName ?? "OTC Counter"}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px] uppercase">Prescription / Rx #</span>
                <span className="font-mono font-semibold text-slate-900">{invoice.prescriptionRef ?? "N/A"}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px] uppercase">Dispensed By</span>
                <span className="font-medium text-slate-800">{invoice.createdBy?.fullName ?? "Pharmacist"}</span>
              </div>
            </div>
          )}

          {invoice.sectorCode === "ELECTRONICS" && (
            <div className="grid grid-cols-2 gap-x-4 gap-y-1.5">
              <div>
                <span className="text-slate-400 block text-[10px] uppercase">Job / Repair Ticket</span>
                <span className="font-mono font-semibold text-slate-900">{ticketRef ?? "Direct Store Sale"}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px] uppercase">Sales / Engineer</span>
                <span className="font-semibold text-slate-900">
                  {technicianName ?? invoice.createdBy?.fullName ?? "Store Rep"}
                </span>
              </div>
            </div>
          )}

          {invoice.sectorCode === "WHOLESALE" && (
            <div className="grid grid-cols-2 gap-x-4 gap-y-1.5">
              <div>
                <span className="text-slate-400 block text-[10px] uppercase">Buyer PO / Challan</span>
                <span className="font-mono font-semibold text-slate-900">{poRef ?? "Standard B2B"}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px] uppercase">Transport / LR #</span>
                <span className="font-semibold text-slate-900">{transportRef ?? "Self Pickup"}</span>
              </div>
              {vehicleNo && (
                <div>
                  <span className="text-slate-400 block text-[10px] uppercase">Vehicle #</span>
                  <span className="font-mono font-semibold text-slate-900">{vehicleNo}</span>
                </div>
              )}
            </div>
          )}

          {invoice.sectorCode === "SERVICES" && (
            <div className="grid grid-cols-2 gap-x-4 gap-y-1.5">
              <div className="col-span-2">
                <span className="text-slate-400 block text-[10px] uppercase">Engagement / Project</span>
                <span className="font-semibold text-slate-900">
                  {projectTitle ?? "Advisory & Consulting Engagement"}
                </span>
              </div>
              {billingPeriod && (
                <div>
                  <span className="text-slate-400 block text-[10px] uppercase">Billing Period</span>
                  <span className="font-medium text-slate-800">{billingPeriod}</span>
                </div>
              )}
              {poRef && (
                <div>
                  <span className="text-slate-400 block text-[10px] uppercase">Contract / SOW Ref</span>
                  <span className="font-mono font-semibold text-slate-900">{poRef}</span>
                </div>
              )}
            </div>
          )}

          {invoice.sectorCode === "TEXTILE" && (
            <div className="grid grid-cols-2 gap-x-4 gap-y-1.5">
              <div>
                <span className="text-slate-400 block text-[10px] uppercase">Floor Executive</span>
                <span className="font-semibold text-slate-900">
                  {salesperson ?? invoice.createdBy?.fullName ?? "Showroom Counter"}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px] uppercase">Exchange Policy</span>
                <span className="font-semibold text-slate-900">{exchangeDays} Days (Tags Intact)</span>
              </div>
            </div>
          )}

          {invoice.sectorCode === "RETAIL" && (
            <div className="grid grid-cols-2 gap-x-4 gap-y-1.5">
              <div>
                <span className="text-slate-400 block text-[10px] uppercase">POS Counter</span>
                <span className="font-semibold text-slate-900">Terminal #{counterNo || "1"}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px] uppercase">Cashier</span>
                <span className="font-semibold text-slate-900">{invoice.createdBy?.fullName ?? "Counter Staff"}</span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Line Items Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-900 text-slate-100 uppercase tracking-wider text-[10px]">
            <tr>
              <th className="px-5 py-3 font-semibold w-10">#</th>
              <th className="px-4 py-3 font-semibold">
                {invoice.sectorCode === "PHARMACY"
                  ? "Medicine / Formulation"
                  : invoice.sectorCode === "SERVICES"
                    ? "Service / Deliverable"
                    : theme.isLodge
                      ? "Room Tariff / Hospitality Item"
                      : "Item & SKU"}
              </th>
              {invoice.sectorCode === "PHARMACY" && <th className="px-4 py-3 font-semibold">Batch &amp; Expiry</th>}
              {invoice.sectorCode === "ELECTRONICS" && <th className="px-4 py-3 font-semibold">Serial / Warranty</th>}
              {invoice.sectorCode === "TEXTILE" && <th className="px-4 py-3 font-semibold">Size / Color</th>}
              <th className="px-4 py-3 font-semibold text-right">
                {theme.isLodge ? "Qty / Nights" : invoice.sectorCode === "SERVICES" ? "Units / Hrs" : "Qty"}
              </th>
              <th className="px-4 py-3 font-semibold text-right">Rate</th>
              {hasItemDiscount && <th className="px-4 py-3 font-semibold text-right">Disc</th>}
              <th className="px-4 py-3 font-semibold text-right">Tax</th>
              <th className="px-5 py-3 font-semibold text-right">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200/80 tabular-nums">
            {invoice.items.map((it, idx) => (
              <tr key={it.id} className="even:bg-slate-50/45">
                <td className="px-5 py-3 text-slate-400 font-medium">{idx + 1}</td>
                <td className="px-4 py-3">
                  <div className="font-semibold text-slate-900">{it.itemName}</div>
                  {it.sku && <div className="text-[10px] font-mono text-slate-400 mt-0.5">SKU: {it.sku}</div>}
                  {it.notes && <div className="text-[11px] text-slate-500 mt-0.5">{it.notes}</div>}
                </td>

                {invoice.sectorCode === "PHARMACY" && (
                  <td className="px-4 py-3 font-mono text-[11px] text-slate-700">
                    <div>{it.batchNumber ?? "—"}</div>
                    <div className="text-[10px] text-slate-500">
                      Exp: {it.expiryDate ? new Date(it.expiryDate).toLocaleDateString() : "—"}
                    </div>
                  </td>
                )}

                {invoice.sectorCode === "ELECTRONICS" && (
                  <td className="px-4 py-3 font-mono text-[11px] text-slate-700">
                    <div>S/N: {it.serialNumber ?? "—"}</div>
                    <div className="text-[10px] text-sky-700 font-sans font-semibold">
                      {it.warrantyMonths ? `${it.warrantyMonths} months warranty` : "Standard"}
                    </div>
                  </td>
                )}

                {invoice.sectorCode === "TEXTILE" && (
                  <td className="px-4 py-3 text-[11px] text-slate-700">
                    <span className="font-semibold">{it.size ?? "FS"}</span>
                    {it.color && <span> • {it.color}</span>}
                    {it.variant && <div className="text-[10px] text-slate-400">{it.variant}</div>}
                  </td>
                )}

                <td className="px-4 py-3 text-right whitespace-nowrap font-medium text-slate-800">
                  {it.quantity} {it.unit}
                </td>
                <td className="px-4 py-3 text-right text-slate-700">{formatCurrency(it.unitPrice, currency)}</td>
                {hasItemDiscount && (
                  <td className="px-4 py-3 text-right text-emerald-700">
                    {Number(it.discountAmount || 0) > 0 ? `-${formatCurrency(it.discountAmount!, currency)}` : "—"}
                  </td>
                )}
                <td className="px-4 py-3 text-right text-slate-600">
                  <div>{formatCurrency(it.taxAmount, currency)}</div>
                  <div className="text-[10px] text-slate-400">{it.taxRate}%</div>
                </td>
                <td className="px-5 py-3 text-right font-bold text-slate-900">
                  {formatCurrency(it.lineTotal, currency)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Bottom Summary: Tax Breakdown + Amount in Words + Financial Totals */}
      <div className="p-6 sm:px-7 py-5 bg-slate-50/70 border-t border-slate-200 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Words + Tax Summary + Payments */}
        <div className="lg:col-span-7 space-y-4 text-xs">
          <div className="rounded-xl bg-white border border-slate-200 p-3.5">
            <div className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
              Total Amount in Words
            </div>
            <div className="text-xs font-semibold text-slate-800 mt-1">
              {amountToWords(grandTotalNum, currency)}
            </div>
          </div>

          {taxBreakdown.length > 0 && (
            <div className="rounded-xl bg-white border border-slate-200 overflow-hidden">
              <div className="px-3.5 py-2 bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase tracking-widest text-slate-500">
                Tax Breakup Summary
              </div>
              <table className="w-full text-left text-[11px] tabular-nums">
                <thead className="text-slate-500 border-b border-slate-100">
                  <tr>
                    <th className="px-3.5 py-1.5 font-semibold">Tax Rate</th>
                    <th className="px-3.5 py-1.5 font-semibold text-right">Taxable Value</th>
                    {currency === "INR" ? (
                      <>
                        <th className="px-3.5 py-1.5 font-semibold text-right">CGST</th>
                        <th className="px-3.5 py-1.5 font-semibold text-right">SGST</th>
                      </>
                    ) : (
                      <th className="px-3.5 py-1.5 font-semibold text-right">Tax Amt</th>
                    )}
                    <th className="px-3.5 py-1.5 font-semibold text-right">Total Tax</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {taxBreakdown.map((tb) => (
                    <tr key={tb.rate}>
                      <td className="px-3.5 py-1.5 font-mono font-semibold text-slate-700">{tb.rate}%</td>
                      <td className="px-3.5 py-1.5 text-right">{formatCurrency(tb.taxable, currency)}</td>
                      {currency === "INR" ? (
                        <>
                          <td className="px-3.5 py-1.5 text-right">{formatCurrency(tb.tax / 2, currency)}</td>
                          <td className="px-3.5 py-1.5 text-right">{formatCurrency(tb.tax / 2, currency)}</td>
                        </>
                      ) : (
                        <td className="px-3.5 py-1.5 text-right">{formatCurrency(tb.tax, currency)}</td>
                      )}
                      <td className="px-3.5 py-1.5 text-right font-semibold text-slate-900">
                        {formatCurrency(tb.tax, currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {invoice.payments.length > 0 && (
            <div className="rounded-xl bg-white border border-slate-200 p-3.5 space-y-1">
              <div className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
                Payment Transactions
              </div>
              {invoice.payments.map((p) => (
                <div key={p.id} className="flex items-center justify-between font-mono text-[11px] text-slate-700">
                  <span>
                    {p.method}
                    {p.reference ? ` • ${p.reference}` : ""}
                    <span className="text-slate-400 ml-1.5 font-sans">
                      ({new Date(p.paidAt).toLocaleDateString()})
                    </span>
                  </span>
                  <span className="font-semibold text-slate-900">{formatCurrency(p.amount, currency)}</span>
                </div>
              ))}
            </div>
          )}

          {invoice.notes && (
            <div className="text-xs text-slate-600 px-1">
              <strong className="text-slate-800">Notes:</strong> {invoice.notes}
            </div>
          )}
        </div>

        {/* Right: Totals Ledger */}
        <div className="lg:col-span-5 rounded-xl bg-white border border-slate-200 overflow-hidden text-xs tabular-nums">
          <div className="p-4 space-y-2">
            <div className="flex justify-between text-slate-600">
              <span>Gross Subtotal</span>
              <span className="font-medium text-slate-900">{formatCurrency(subtotalNum, currency)}</span>
            </div>
            {discountTotal > 0 && (
              <div className="flex justify-between text-emerald-700">
                <span>Total Discount</span>
                <span>-{formatCurrency(discountTotal, currency)}</span>
              </div>
            )}
            <div className="flex justify-between text-slate-600">
              <span>Taxable Value</span>
              <span>{formatCurrency(taxableTotalNum, currency)}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Total Tax / GST</span>
              <span>{formatCurrency(taxTotalNum, currency)}</span>
            </div>
            {serviceCharge > 0 && (
              <div className="flex justify-between text-slate-600">
                <span>{theme.isLodge ? "Room / Lodge Service" : "Service Charge"}</span>
                <span>{formatCurrency(serviceCharge, currency)}</span>
              </div>
            )}
          </div>

          <div className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider">Grand Total</span>
            <span className="text-lg font-extrabold">{formatCurrency(grandTotalNum, currency)}</span>
          </div>

          <div className="p-4 space-y-1.5 bg-slate-50/70">
            <div className="flex justify-between text-slate-600">
              <span>Amount Paid</span>
              <span className="font-semibold text-emerald-700">{formatCurrency(invoice.amountPaid, currency)}</span>
            </div>
            <div className="flex justify-between pt-1.5 border-t border-slate-200 font-bold">
              <span className="text-slate-700">Balance Due</span>
              <span className={balanceDueNum > 0 ? "text-rose-600" : "text-emerald-700"}>
                {balanceDueNum > 0 ? formatCurrency(balanceDueNum, currency) : `${formatCurrency(0, currency)} (Settled)`}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Footer Declaration & Signatory */}
      <div className="px-6 sm:px-7 py-4 border-t border-slate-200 bg-white flex flex-col sm:flex-row sm:items-end justify-between gap-6 text-[11px] text-slate-500">
        <div className="max-w-lg space-y-1">
          <div className="font-bold uppercase tracking-wider text-[10px] text-slate-400">
            Declaration &amp; Terms
          </div>
          <p className="leading-relaxed">
            {invoice.sectorCode === "PHARMACY" &&
              "Schedule H / Rx Advisory: Dispensed against valid prescription. Please verify batch number & expiry before consumption."}
            {invoice.sectorCode === "ELECTRONICS" &&
              "Warranty Certificate: Store/manufacturer warranty is valid strictly against the Serial/IMEI number printed on this invoice."}
            {invoice.sectorCode === "TEXTILE" &&
              `Exchange Policy: Unwashed garments with original tags intact are eligible for size exchange within ${exchangeDays} days.`}
            {invoice.sectorCode === "WHOLESALE" &&
              "B2B Terms: We declare that this invoice shows the actual price of the goods described and that all particulars are true and correct."}
            {invoice.sectorCode === "SERVICES" &&
              "Remittance: Please quote the invoice number on bank transfers. Late payments may be subject to agreed contract terms."}
            {invoice.sectorCode === "RESTAURANT" &&
              (theme.isLodge
                ? "Hospitality Folio: Guest agrees to room tariff, statutory GST, and room service charges settled upon check-out."
                : "Thank you for dining with us! All prices are accounted under applicable GST regulations.")}
            {invoice.sectorCode === "RETAIL" &&
              (invoice.tenant.receiptFooter ||
                "Thank you for your business! Subject to local jurisdiction. Goods once sold can be exchanged as per store policy.")}
          </p>
        </div>

        <div className="sm:text-right shrink-0">
          <div className="text-[10px] font-semibold text-slate-500">
            For {invoice.tenant.legalName || invoice.tenant.name}
          </div>
          <div className="h-9 border-b border-slate-300 w-44 sm:ml-auto" />
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-600 mt-1">
            {theme.isLodge ? "Guest / Reception Signature" : "Authorized Signatory"}
          </div>
        </div>
      </div>
    </div>
  );
}
