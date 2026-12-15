"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  CreditCard,
  Plus,
  Printer,
  Receipt,
  RotateCcw,
  Search,
  Trash2,
} from "lucide-react";
import { Badge, statusTone } from "@/components/ui/Badge";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState, ErrorBanner, LoadingState } from "@/components/ui/DataState";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/ToastProvider";
import { SectorInvoiceTemplate, type SectorInvoiceDetail } from "@/components/billing/SectorInvoiceTemplate";
import { formatCurrency } from "@/lib/constants";

interface BranchOption {
  id: string;
  name: string;
  code: string;
  shop: { id: string; name: string; sector: { code: string; name: string } };
}

interface ProductOption {
  id: string;
  name: string;
  sku: string;
  unit: string;
  sectorCode: string;
  sellingPrice: string;
  wholesalePrice: string | null;
  minWholesaleQty: number | null;
  taxRate: string;
  trackBatchExpiry: boolean;
  batchNumber: string | null;
  expiryDate: string | null;
  requiresPrescription: boolean;
  trackSerial: boolean;
  warrantyMonths: number | null;
  size: string | null;
  color: string | null;
  variant: string | null;
  inventoryItems: Array<{ branchId: string; quantity: string }>;
}

interface CustomerOption {
  id: string;
  name: string;
  phone: string | null;
  customerType: string;
  creditLimit: string;
  outstandingBalance: string;
}

interface CartLine {
  key: string;
  productId: string | null;
  itemName: string;
  sku: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  taxRate: number;
  discountAmount: number;
  size: string;
  color: string;
  serialNumber: string;
  warrantyMonths: number | "";
  batchNumber: string;
  notes: string;
}

interface SplitPaymentLine {
  method: "CASH" | "CARD" | "UPI" | "BANK_TRANSFER";
  amount: string;
  reference: string;
}

interface InvoiceRow {
  id: string;
  invoiceNumber: string;
  creditNoteNumber: string | null;
  sectorCode: string;
  status: string;
  subtotal: string;
  taxTotal: string;
  serviceCharge: string;
  grandTotal: string;
  amountPaid: string;
  balanceDue: string;
  orderType: string | null;
  tableNumber: string | null;
  kotStatus: string | null;
  doctorName: string | null;
  prescriptionRef: string | null;
  sectorDataJson?: Record<string, unknown> | null;
  issuedAt: string;
  branch: { id: string; name: string; code: string };
  shop: { id: string; name: string };
  customer: { id: string; name: string; phone: string | null } | null;
  createdBy: { fullName: string } | null;
}

type InvoiceDetail = SectorInvoiceDetail;

export default function BillingPage() {
  const { notify } = useToast();
  const [branches, setBranches] = useState<BranchOption[]>([]);
  const [products, setProducts] = useState<ProductOption[]>([]);
  const [customers, setCustomers] = useState<CustomerOption[]>([]);
  const [invoices, setInvoices] = useState<InvoiceRow[]>([]);
  const [currency, setCurrency] = useState("INR");
  const [permissions, setPermissions] = useState<string[]>([]);
  const [userRole, setUserRole] = useState("");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  // POS Builder State
  const [posOpen, setPosOpen] = useState(false);
  const [selectedBranchId, setSelectedBranchId] = useState("");
  const [selectedCustomerId, setSelectedCustomerId] = useState("");
  const [productQuery, setProductQuery] = useState("");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [discountTotal, setDiscountTotal] = useState(0);
  const [serviceCharge, setServiceCharge] = useState(0);
  const [orderType, setOrderType] = useState("DINE_IN");
  const [tableNumber, setTableNumber] = useState("");
  const [roomNumber, setRoomNumber] = useState("");
  const [guestName, setGuestName] = useState("");
  const [guestIdProof, setGuestIdProof] = useState("");
  const [checkInDate, setCheckInDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [checkOutDate, setCheckOutDate] = useState("");
  const [stayNights, setStayNights] = useState("1");
  const [guestsCount, setGuestsCount] = useState("1");
  const [stewardName, setStewardName] = useState("");

  const [doctorName, setDoctorName] = useState("");
  const [prescriptionRef, setPrescriptionRef] = useState("");
  const [patientAge, setPatientAge] = useState("");

  const [ticketRef, setTicketRef] = useState("");
  const [technicianName, setTechnicianName] = useState("");

  const [poRef, setPoRef] = useState("");
  const [transportRef, setTransportRef] = useState("");
  const [vehicleNo, setVehicleNo] = useState("");
  const [dueDate, setDueDate] = useState("");

  const [projectTitle, setProjectTitle] = useState("");
  const [billingPeriod, setBillingPeriod] = useState("");

  const [salesperson, setSalesperson] = useState("");
  const [exchangeDays, setExchangeDays] = useState("7");
  const [counterNo, setCounterNo] = useState("1");

  const [notes, setNotes] = useState("");
  const [isQuotation, setIsQuotation] = useState(false);
  const [splitPayments, setSplitPayments] = useState<SplitPaymentLine[]>([
    { method: "UPI", amount: "", reference: "" },
  ]);
  const [submitting, setSubmitting] = useState(false);

  // Detail / Receipt & Payment Modals
  const [detailInvoice, setDetailInvoice] = useState<InvoiceDetail | null>(null);
  const [receiptMode, setReceiptMode] = useState<"A4" | "THERMAL">("A4");
  const [paymentModalInvoice, setPaymentModalInvoice] = useState<InvoiceRow | null>(null);
  const [newPaymentAmount, setNewPaymentAmount] = useState("");
  const [newPaymentMethod, setNewPaymentMethod] = useState<"CASH" | "CARD" | "UPI" | "BANK_TRANSFER">("UPI");
  const [newPaymentRef, setNewPaymentRef] = useState("");
  const [refundTarget, setRefundTarget] = useState<InvoiceRow | null>(null);

  const loadBootstrap = useCallback(async () => {
    const [meRes, brRes, prodRes, custRes] = await Promise.all([
      fetch("/api/auth/me"),
      fetch("/api/tenant/branches"),
      fetch("/api/tenant/products?pageSize=100"),
      fetch("/api/tenant/customers"),
    ]);
    const meJson = await meRes.json();
    const brJson = await brRes.json();
    const prodJson = await prodRes.json();
    const custJson = await custRes.json();

    if (meRes.ok && meJson.user) {
      setCurrency(meJson.user.currency || "INR");
      setPermissions(meJson.user.permissions || []);
      setUserRole(meJson.user.role || "");
    }
    if (brRes.ok) {
      const brList: BranchOption[] = brJson.branches ?? [];
      setBranches(brList);
      setSelectedBranchId((prev) => prev || brList[0]?.id || "");
    }
    if (prodRes.ok) setProducts(prodJson.products ?? []);
    if (custRes.ok) setCustomers(custJson.customers ?? []);
  }, []);

  const loadInvoices = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        pageSize: "12",
        ...(search ? { search } : {}),
        ...(statusFilter ? { status: statusFilter } : {}),
      });
      const res = await fetch(`/api/tenant/invoices?${qs}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Failed to load invoices");
      setInvoices(json.invoices);
      setTotalPages(json.pagination.totalPages);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load invoices");
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter]);

  useEffect(() => {
    const id = setTimeout(() => {
      void loadBootstrap();
    }, 0);
    return () => clearTimeout(id);
  }, [loadBootstrap]);

  useEffect(() => {
    const id = setTimeout(() => {
      void loadInvoices();
    }, 0);
    return () => clearTimeout(id);
  }, [loadInvoices]);

  const activeBranch = useMemo(
    () => branches.find((b) => b.id === selectedBranchId) ?? branches[0],
    [branches, selectedBranchId]
  );
  const activeSectorCode = activeBranch?.shop.sector.code ?? "RETAIL";

  const filteredProducts = useMemo(() => {
    const q = productQuery.trim().toLowerCase();
    return products
      .filter((p) =>
        q
          ? p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q)
          : true
      )
      .slice(0, 24);
  }, [products, productQuery]);

  function addProductToCart(p: ProductOption) {
    setCart((prev) => {
      const existing = prev.find((l) => l.productId === p.id);
      if (existing && !p.trackSerial) {
        return prev.map((l) => {
          if (l.key !== existing.key) return l;
          const nextQty = l.quantity + 1;
          const useWholesale =
            activeSectorCode === "WHOLESALE" &&
            p.wholesalePrice &&
            p.minWholesaleQty &&
            nextQty >= p.minWholesaleQty;
          return {
            ...l,
            quantity: nextQty,
            unitPrice: useWholesale ? Number(p.wholesalePrice) : Number(p.sellingPrice),
          };
        });
      }
      return [
        ...prev,
        {
          key: `${p.id}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          productId: p.id,
          itemName: p.name,
          sku: p.sku,
          quantity: 1,
          unit: p.unit,
          unitPrice: Number(p.sellingPrice),
          taxRate: Number(p.taxRate),
          discountAmount: 0,
          size: p.size ?? "",
          color: p.color ?? "",
          serialNumber: "",
          warrantyMonths: p.warrantyMonths ?? "",
          batchNumber: p.batchNumber ?? "",
          notes: "",
        },
      ];
    });
  }

  function addCustomLineToCart() {
    setCart((prev) => [
      ...prev,
      {
        key: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        productId: null,
        itemName:
          activeSectorCode === "RESTAURANT" && (orderType === "ROOM_STAY" || orderType === "ROOM_SERVICE")
            ? "Room Tariff / Extra Bed"
            : activeSectorCode === "SERVICES"
              ? "Consulting / Milestone Fee"
              : "Custom Line Item",
        sku: "CUSTOM",
        quantity: 1,
        unit: activeSectorCode === "RESTAURANT" && orderType === "ROOM_STAY" ? "NIGHT" : "UNIT",
        unitPrice: 0,
        taxRate: activeSectorCode === "RESTAURANT" ? 12 : 18,
        discountAmount: 0,
        size: "",
        color: "",
        serialNumber: "",
        warrantyMonths: "",
        batchNumber: "",
        notes: "",
      },
    ]);
  }

  const totals = useMemo(() => {
    let subtotal = 0;
    let taxTotal = 0;
    for (const line of cart) {
      const raw = line.unitPrice * line.quantity;
      const net = Math.max(0, raw - line.discountAmount);
      const tax = (net * line.taxRate) / 100;
      subtotal += raw;
      taxTotal += tax;
    }
    const grandTotal = Math.max(0, subtotal - discountTotal + taxTotal + serviceCharge);
    return {
      subtotal: Number(subtotal.toFixed(2)),
      taxTotal: Number(taxTotal.toFixed(2)),
      grandTotal: Number(grandTotal.toFixed(2)),
    };
  }, [cart, discountTotal, serviceCharge]);

  async function handleCreateInvoice(e: React.FormEvent) {
    e.preventDefault();
    if (!activeBranch) {
      notify("Select a branch first", "error");
      return;
    }
    if (cart.length === 0) {
      notify("Add at least one item to the invoice", "error");
      return;
    }
    setSubmitting(true);
    try {
      const normalizedPayments = isQuotation
        ? []
        : splitPayments
            .map((sp, index) => ({
              method: sp.method,
              amount:
                sp.amount === "" && index === 0 && splitPayments.length === 1
                  ? totals.grandTotal
                  : Number(sp.amount || 0),
              reference: sp.reference || null,
            }))
            .filter((sp) => sp.amount > 0);

      const isLodgeOrder =
        activeSectorCode === "RESTAURANT" && (orderType === "ROOM_STAY" || orderType === "ROOM_SERVICE");

      const sectorData: Record<string, unknown> =
        activeSectorCode === "RESTAURANT"
          ? isLodgeOrder
            ? {
                roomNumber: roomNumber || null,
                guestName: guestName || null,
                guestIdProof: guestIdProof || null,
                checkInDate: orderType === "ROOM_STAY" ? checkInDate || null : null,
                checkOutDate: orderType === "ROOM_STAY" ? checkOutDate || null : null,
                nights: orderType === "ROOM_STAY" ? stayNights || null : null,
                guestsCount: orderType === "ROOM_STAY" ? guestsCount || null : null,
              }
            : { stewardName: stewardName || null }
          : activeSectorCode === "PHARMACY"
            ? { patientAge: patientAge || null }
            : activeSectorCode === "ELECTRONICS"
              ? { ticketRef: ticketRef || null, technicianName: technicianName || null }
              : activeSectorCode === "WHOLESALE"
                ? { poRef: poRef || null, transportRef: transportRef || null, vehicleNo: vehicleNo || null }
                : activeSectorCode === "SERVICES"
                  ? {
                      projectTitle: projectTitle || null,
                      billingPeriod: billingPeriod || null,
                      poRef: poRef || null,
                    }
                  : activeSectorCode === "TEXTILE"
                    ? { salesperson: salesperson || null, exchangeDays: exchangeDays || "7" }
                    : { counterNo: counterNo || "1" };

      const res = await fetch("/api/tenant/invoices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          branchId: activeBranch.id,
          customerId: selectedCustomerId || null,
          sectorCode: activeSectorCode,
          isQuotation,
          discountTotal,
          serviceCharge,
          dueDate: dueDate || null,
          notes: notes || null,
          orderType: activeSectorCode === "RESTAURANT" ? orderType : null,
          tableNumber:
            activeSectorCode === "RESTAURANT"
              ? isLodgeOrder
                ? roomNumber || null
                : tableNumber || null
              : null,
          kotStatus:
            activeSectorCode === "RESTAURANT" && !isQuotation && orderType !== "ROOM_STAY"
              ? "PENDING"
              : null,
          doctorName: activeSectorCode === "PHARMACY" ? doctorName || null : null,
          prescriptionRef: activeSectorCode === "PHARMACY" ? prescriptionRef || null : null,
          sectorData,
          items: cart.map((l) => ({
            productId: l.productId,
            itemName: l.itemName,
            sku: l.sku,
            quantity: l.quantity,
            unit: l.unit,
            unitPrice: l.unitPrice,
            discountAmount: l.discountAmount,
            taxRate: l.taxRate,
            size: l.size || null,
            color: l.color || null,
            serialNumber: l.serialNumber || null,
            warrantyMonths: l.warrantyMonths === "" ? null : Number(l.warrantyMonths),
            batchNumber: l.batchNumber || null,
            notes: l.notes || null,
          })),
          payments: normalizedPayments,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        notify(json.error ?? "Failed to issue invoice", "error");
        return;
      }
      notify(
        `${isQuotation ? "Saved quotation" : "Issued"} ${json.invoice.invoiceNumber}${json.overageApplied ? " (overage metered)" : ""}`,
        "success"
      );
      setPosOpen(false);
      setIsQuotation(false);
      setCart([]);
      setDiscountTotal(0);
      setServiceCharge(0);
      setRoomNumber("");
      setGuestName("");
      setGuestIdProof("");
      setCheckOutDate("");
      setStayNights("1");
      setGuestsCount("1");
      setTicketRef("");
      setPoRef("");
      setTransportRef("");
      setVehicleNo("");
      setDueDate("");
      setProjectTitle("");
      setBillingPeriod("");
      setSplitPayments([{ method: "UPI", amount: "", reference: "" }]);
      loadInvoices();
      loadBootstrap();
    } finally {
      setSubmitting(false);
    }
  }

  async function convertQuotation(invId: string) {
    const res = await fetch(`/api/tenant/invoices/${invId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "CONVERT_QUOTATION" }),
    });
    const json = await res.json();
    if (!res.ok) {
      notify(json.error ?? "Failed to convert quotation", "error");
      return;
    }
    notify(`Converted to invoice ${json.invoice.invoiceNumber}`, "success");
    loadInvoices();
    loadBootstrap();
  }

  async function openInvoiceDetail(id: string) {
    const res = await fetch(`/api/tenant/invoices/${id}`);
    const json = await res.json();
    if (!res.ok) {
      notify(json.error ?? "Unable to load invoice", "error");
      return;
    }
    setDetailInvoice(json.invoice);
    setReceiptMode(
      json.invoice.tenant?.printingPreference === "THERMAL_80MM" ? "THERMAL" : "A4"
    );
  }

  async function handleRecordPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!paymentModalInvoice) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/tenant/invoices/${paymentModalInvoice.id}/payments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: Number(newPaymentAmount),
          method: newPaymentMethod,
          reference: newPaymentRef || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        notify(json.error ?? "Payment failed", "error");
        return;
      }
      notify("Payment recorded", "success");
      setPaymentModalInvoice(null);
      setNewPaymentAmount("");
      setNewPaymentRef("");
      loadInvoices();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleKotUpdate(invId: string, kotStatus: "PREPARING" | "SERVED") {
    const res = await fetch(`/api/tenant/invoices/${invId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "UPDATE_KOT", kotStatus }),
    });
    if (res.ok) {
      notify(`KOT marked ${kotStatus}`, "success");
      loadInvoices();
    }
  }

  async function handleRefund() {
    if (!refundTarget) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/tenant/invoices/${refundTarget.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "REFUND" }),
      });
      const json = await res.json();
      if (!res.ok) {
        notify(json.error ?? "Refund failed", "error");
        return;
      }
      notify(`Refunded ${refundTarget.invoiceNumber} & restocked items`, "success");
      setRefundTarget(null);
      loadInvoices();
    } finally {
      setSubmitting(false);
    }
  }

  const canRefund = userRole === "CLIENT_OWNER" || permissions.includes("billing:refund");
  const canCreate = userRole === "CLIENT_OWNER" || permissions.includes("billing:create");

  const billingSummary = useMemo(() => {
    let totalBilled = 0;
    let totalPaid = 0;
    let totalDue = 0;
    let quotationCount = 0;
    for (const inv of invoices) {
      if (inv.status === "QUOTATION") {
        quotationCount += 1;
        continue;
      }
      if (inv.status !== "CANCELLED" && inv.status !== "REFUNDED") {
        totalBilled += Number(inv.grandTotal);
        totalPaid += Number(inv.amountPaid);
        totalDue += Number(inv.balanceDue);
      }
    }
    return { totalBilled, totalPaid, totalDue, quotationCount };
  }, [invoices]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Billing &amp; Sector POS</h1>
          <p className="text-sm text-slate-500">
            Issue GST invoices, manage KOT/prescriptions/serials, and record split payments.
          </p>
        </div>
        {canCreate && (
          <button
            type="button"
            onClick={() => setPosOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white px-4 py-2.5 text-sm font-semibold shadow-xs transition-colors"
          >
            <Plus className="w-4 h-4" /> New Invoice / POS
          </button>
        )}
      </div>

      {/* Billing Register Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="billing-kpi">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Page Billed Volume</div>
          <div className="text-xl font-bold text-slate-900 mt-1 tabular-nums">
            {formatCurrency(billingSummary.totalBilled, currency)}
          </div>
        </div>
        <div className="billing-kpi">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Collected</div>
          <div className="text-xl font-bold text-emerald-700 mt-1 tabular-nums">
            {formatCurrency(billingSummary.totalPaid, currency)}
          </div>
        </div>
        <div className="billing-kpi">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Balance Receivable</div>
          <div className={`text-xl font-bold mt-1 tabular-nums ${billingSummary.totalDue > 0 ? "text-amber-700" : "text-slate-900"}`}>
            {formatCurrency(billingSummary.totalDue, currency)}
          </div>
        </div>
        <div className="billing-kpi">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Open Quotations</div>
          <div className="text-xl font-bold text-blue-700 mt-1 tabular-nums">
            {billingSummary.quotationCount}
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="billing-card p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search invoice # or customer name..."
            className="w-full rounded-xl border border-slate-200 pl-9 pr-3 py-2 text-sm"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
        >
          <option value="">All Statuses</option>
          <option value="PAID">Paid</option>
          <option value="PARTIALLY_PAID">Partially Paid</option>
          <option value="ISSUED">Issued (Unpaid)</option>
          <option value="QUOTATION">Quotations</option>
          <option value="REFUNDED">Refunded</option>
        </select>
      </div>

      {loading ? (
        <LoadingState label="Loading invoices..." />
      ) : error ? (
        <ErrorBanner message={error} onRetry={loadInvoices} />
      ) : invoices.length === 0 ? (
        <EmptyState
          title="No invoices found"
          description="Issue a new invoice from the POS builder to get started."
        />
      ) : (
        <div className="rounded-2xl bg-white border border-slate-200 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 font-semibold">Invoice #</th>
                  <th className="px-4 py-3 font-semibold">Branch &amp; Sector</th>
                  <th className="px-4 py-3 font-semibold">Customer / Context</th>
                  <th className="px-4 py-3 font-semibold">Total</th>
                  <th className="px-4 py-3 font-semibold">Balance Due</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {invoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => openInvoiceDetail(inv.id)}
                        className="font-mono font-semibold text-indigo-600 hover:underline"
                      >
                        {inv.invoiceNumber}
                      </button>
                      <div className="text-[11px] text-slate-400">
                        {new Date(inv.issuedAt).toLocaleString()}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-800">{inv.branch.name}</div>
                      <span className="text-[11px] font-mono text-indigo-600">{inv.sectorCode}</span>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <div className="font-medium text-slate-900">
                        {inv.sectorDataJson?.guestName
                          ? String(inv.sectorDataJson.guestName)
                          : inv.customer?.name ?? "Walk-in"}
                      </div>
                      {inv.sectorCode === "RESTAURANT" && (inv.orderType === "ROOM_STAY" || inv.orderType === "ROOM_SERVICE") ? (
                        <div className="text-amber-700 font-medium">
                          Room {String(inv.sectorDataJson?.roomNumber ?? inv.tableNumber ?? "—")} ({inv.orderType.replace(/_/g, " ")})
                          {inv.sectorDataJson?.nights ? ` • ${String(inv.sectorDataJson.nights)}N` : ""}
                        </div>
                      ) : inv.tableNumber ? (
                        <div className="text-slate-500">
                          Table {inv.tableNumber} ({inv.orderType}) • KOT:{" "}
                          <strong>{inv.kotStatus}</strong>
                        </div>
                      ) : null}
                      {inv.prescriptionRef && (
                        <div className="text-slate-500">
                          Rx: {inv.prescriptionRef} ({inv.doctorName})
                        </div>
                      )}
                      {inv.sectorDataJson?.projectTitle ? (
                        <div className="text-slate-500 truncate max-w-[200px]">
                          Project: {String(inv.sectorDataJson.projectTitle)}
                        </div>
                      ) : null}
                      {inv.sectorDataJson?.poRef && inv.sectorCode === "WHOLESALE" ? (
                        <div className="text-slate-500 font-mono">
                          PO: {String(inv.sectorDataJson.poRef)}
                        </div>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 font-semibold text-slate-900">
                      {formatCurrency(inv.grandTotal, currency)}
                    </td>
                    <td className="px-4 py-3 text-xs font-medium text-slate-700">
                      {formatCurrency(inv.balanceDue, currency)}
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={statusTone(inv.status)}>{inv.status}</Badge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openInvoiceDetail(inv.id)}
                          className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100"
                          title="View / Print Receipt"
                        >
                          <Printer className="w-3.5 h-3.5" />
                        </button>
                        {Number(inv.balanceDue) > 0 &&
                          inv.status !== "REFUNDED" &&
                          inv.status !== "QUOTATION" &&
                          canCreate && (
                          <button
                            type="button"
                            onClick={() => {
                              setPaymentModalInvoice(inv);
                              setNewPaymentAmount(inv.balanceDue);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold"
                          >
                            <CreditCard className="w-3 h-3" /> Pay
                          </button>
                        )}
                        {inv.status === "QUOTATION" && canCreate && (
                          <button
                            type="button"
                            onClick={() => convertQuotation(inv.id)}
                            className="px-2.5 py-1 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-700 text-xs font-semibold"
                          >
                            Convert to Invoice
                          </button>
                        )}
                        {inv.sectorCode === "RESTAURANT" && inv.kotStatus && inv.kotStatus !== "SERVED" && (
                          <button
                            type="button"
                            onClick={() => handleKotUpdate(inv.id, "SERVED")}
                            className="px-2 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold"
                          >
                            Serve KOT
                          </button>
                        )}
                        {canRefund && inv.status !== "REFUNDED" && inv.status !== "CANCELLED" && (
                          <button
                            type="button"
                            onClick={() => setRefundTarget(inv)}
                            className="p-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50"
                            title="Refund Invoice"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="px-4 py-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500">
            <span>
              Page {page} of {totalPages}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="p-1.5 rounded-lg border border-slate-200 disabled:opacity-40"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="p-1.5 rounded-lg border border-slate-200 disabled:opacity-40"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* POS & Sector-Aware Invoice Builder Modal */}
      <Modal
        open={posOpen}
        onClose={() => setPosOpen(false)}
        title={`POS & Invoice Builder (${activeSectorCode} Mode)`}
        subtitle={activeBranch ? `${activeBranch.shop.name} — ${activeBranch.name}` : undefined}
        maxWidth="4xl"
      >
        <form onSubmit={handleCreateInvoice} className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Billing Branch</label>
              <select
                value={selectedBranchId}
                onChange={(e) => setSelectedBranchId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.shop.sector.code})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Customer (Optional)</label>
              <select
                value={selectedCustomerId}
                onChange={(e) => setSelectedCustomerId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="">Walk-in Customer</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.customerType})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Scan Barcode / Find SKU (Press Enter to Add)
              </label>
              <input
                type="search"
                value={productQuery}
                onChange={(e) => setProductQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && filteredProducts.length > 0) {
                    e.preventDefault();
                    const exact =
                      filteredProducts.find(
                        (p) => p.sku.toLowerCase() === productQuery.trim().toLowerCase()
                      ) ?? filteredProducts[0];
                    addProductToCart(exact);
                    setProductQuery("");
                    notify(`Added ${exact.name}`, "info");
                  }
                }}
                placeholder="Scan barcode or type SKU + Enter..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          {/* Sector-Specific Metadata Bar */}
          {activeSectorCode === "RESTAURANT" && (
            <div className="rounded-xl bg-amber-50/70 border border-amber-200 p-3.5 text-xs space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-amber-900 mb-1">Order / Folio Mode</label>
                  <select
                    value={orderType}
                    onChange={(e) => setOrderType(e.target.value)}
                    className="w-full rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 font-medium"
                  >
                    <option value="DINE_IN">Restaurant — Dine-In</option>
                    <option value="TAKEAWAY">Restaurant — Takeaway</option>
                    <option value="DELIVERY">Restaurant — Delivery</option>
                    <option value="ROOM_STAY">Lodge — Room Stay Folio</option>
                    <option value="ROOM_SERVICE">Lodge — Room Service (Food to Room)</option>
                  </select>
                </div>
                {orderType === "ROOM_STAY" || orderType === "ROOM_SERVICE" ? (
                  <div>
                    <label className="block font-semibold text-amber-900 mb-1">Room Number</label>
                    <input
                      value={roomNumber}
                      onChange={(e) => setRoomNumber(e.target.value)}
                      placeholder="e.g. R-204"
                      className="w-full rounded-lg border border-amber-300 bg-white px-2.5 py-1.5"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="block font-semibold text-amber-900 mb-1">Table / Token #</label>
                    <input
                      value={tableNumber}
                      onChange={(e) => setTableNumber(e.target.value)}
                      placeholder="e.g. T-04"
                      className="w-full rounded-lg border border-amber-300 bg-white px-2.5 py-1.5"
                    />
                  </div>
                )}
                <div>
                  <label className="block font-semibold text-amber-900 mb-1">
                    {orderType === "ROOM_STAY" || orderType === "ROOM_SERVICE"
                      ? "Room / Hospitality Charge"
                      : "Service Charge"}
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={serviceCharge}
                    onChange={(e) => setServiceCharge(Number(e.target.value))}
                    className="w-full rounded-lg border border-amber-300 bg-white px-2.5 py-1.5"
                  />
                </div>
              </div>

              {(orderType === "ROOM_STAY" || orderType === "ROOM_SERVICE") ? (
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 pt-2 border-t border-amber-200/80">
                  <div className="col-span-2 sm:col-span-1">
                    <label className="block font-semibold text-amber-900 mb-1">Guest Name</label>
                    <input
                      value={guestName}
                      onChange={(e) => setGuestName(e.target.value)}
                      placeholder="Primary Guest"
                      className="w-full rounded-lg border border-amber-300 bg-white px-2.5 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-amber-900 mb-1">Guest ID Ref</label>
                    <input
                      value={guestIdProof}
                      onChange={(e) => setGuestIdProof(e.target.value)}
                      placeholder="ID / Aadhaar"
                      className="w-full rounded-lg border border-amber-300 bg-white px-2.5 py-1.5"
                    />
                  </div>
                  {orderType === "ROOM_STAY" && (
                    <>
                      <div>
                        <label className="block font-semibold text-amber-900 mb-1">Check-In</label>
                        <input
                          type="date"
                          value={checkInDate}
                          onChange={(e) => setCheckInDate(e.target.value)}
                          className="w-full rounded-lg border border-amber-300 bg-white px-2 py-1.5"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-amber-900 mb-1">Check-Out</label>
                        <input
                          type="date"
                          value={checkOutDate}
                          onChange={(e) => setCheckOutDate(e.target.value)}
                          className="w-full rounded-lg border border-amber-300 bg-white px-2 py-1.5"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        <div>
                          <label className="block font-semibold text-amber-900 mb-1">Nights</label>
                          <input
                            type="number"
                            min={1}
                            value={stayNights}
                            onChange={(e) => setStayNights(e.target.value)}
                            className="w-full rounded-lg border border-amber-300 bg-white px-2 py-1.5"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold text-amber-900 mb-1">Guests</label>
                          <input
                            type="number"
                            min={1}
                            value={guestsCount}
                            onChange={(e) => setGuestsCount(e.target.value)}
                            className="w-full rounded-lg border border-amber-300 bg-white px-2 py-1.5"
                          />
                        </div>
                      </div>
                    </>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="block font-semibold text-amber-900 mb-1">Steward / Server (Optional)</label>
                    <input
                      value={stewardName}
                      onChange={(e) => setStewardName(e.target.value)}
                      placeholder="Server name"
                      className="w-full rounded-lg border border-amber-300 bg-white px-2.5 py-1.5"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {activeSectorCode === "PHARMACY" && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-xl bg-emerald-50/70 border border-emerald-200 p-3 text-xs">
              <div>
                <label className="block font-semibold text-emerald-900 mb-1">Prescribing Doctor</label>
                <input
                  value={doctorName}
                  onChange={(e) => setDoctorName(e.target.value)}
                  placeholder="Dr. Name"
                  className="w-full rounded-lg border border-emerald-300 bg-white px-2.5 py-1.5"
                />
              </div>
              <div>
                <label className="block font-semibold text-emerald-900 mb-1">Prescription / Rx Ref</label>
                <input
                  value={prescriptionRef}
                  onChange={(e) => setPrescriptionRef(e.target.value)}
                  placeholder="RX-2026-001"
                  className="w-full rounded-lg border border-emerald-300 bg-white px-2.5 py-1.5"
                />
              </div>
              <div>
                <label className="block font-semibold text-emerald-900 mb-1">Patient Age / Notes</label>
                <input
                  value={patientAge}
                  onChange={(e) => setPatientAge(e.target.value)}
                  placeholder="e.g. 34Y / M"
                  className="w-full rounded-lg border border-emerald-300 bg-white px-2.5 py-1.5"
                />
              </div>
            </div>
          )}

          {activeSectorCode === "ELECTRONICS" && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl bg-sky-50/70 border border-sky-200 p-3 text-xs">
              <div>
                <label className="block font-semibold text-sky-900 mb-1">Repair / Job Ticket Ref</label>
                <input
                  value={ticketRef}
                  onChange={(e) => setTicketRef(e.target.value)}
                  placeholder="JOB-2026-101 (or Direct Sale)"
                  className="w-full rounded-lg border border-sky-300 bg-white px-2.5 py-1.5"
                />
              </div>
              <div>
                <label className="block font-semibold text-sky-900 mb-1">Sales Rep / Technician</label>
                <input
                  value={technicianName}
                  onChange={(e) => setTechnicianName(e.target.value)}
                  placeholder="Staff / Engineer name"
                  className="w-full rounded-lg border border-sky-300 bg-white px-2.5 py-1.5"
                />
              </div>
            </div>
          )}

          {activeSectorCode === "WHOLESALE" && (
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 rounded-xl bg-slate-100 border border-slate-300 p-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-800 mb-1">Buyer PO / Challan Ref</label>
                <input
                  value={poRef}
                  onChange={(e) => setPoRef(e.target.value)}
                  placeholder="PO-9902"
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-800 mb-1">Transport / LR No.</label>
                <input
                  value={transportRef}
                  onChange={(e) => setTransportRef(e.target.value)}
                  placeholder="VRL / LR-442"
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-800 mb-1">Vehicle No.</label>
                <input
                  value={vehicleNo}
                  onChange={(e) => setVehicleNo(e.target.value)}
                  placeholder="KA-01-AB-1234"
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-800 mb-1">Payment Due Date</label>
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
                />
              </div>
            </div>
          )}

          {activeSectorCode === "SERVICES" && (
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 rounded-xl bg-violet-50/70 border border-violet-200 p-3 text-xs">
              <div>
                <label className="block font-semibold text-violet-900 mb-1">Project / Engagement Title</label>
                <input
                  value={projectTitle}
                  onChange={(e) => setProjectTitle(e.target.value)}
                  placeholder="e.g. Q4 Cloud Advisory"
                  className="w-full rounded-lg border border-violet-300 bg-white px-2.5 py-1.5"
                />
              </div>
              <div>
                <label className="block font-semibold text-violet-900 mb-1">Billing Period / Milestone</label>
                <input
                  value={billingPeriod}
                  onChange={(e) => setBillingPeriod(e.target.value)}
                  placeholder="Dec 2026 / Phase 1"
                  className="w-full rounded-lg border border-violet-300 bg-white px-2.5 py-1.5"
                />
              </div>
              <div>
                <label className="block font-semibold text-violet-900 mb-1">Contract / PO Ref</label>
                <input
                  value={poRef}
                  onChange={(e) => setPoRef(e.target.value)}
                  placeholder="SOW-2026-04"
                  className="w-full rounded-lg border border-violet-300 bg-white px-2.5 py-1.5"
                />
              </div>
              <div>
                <label className="block font-semibold text-violet-900 mb-1">Due Date</label>
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="w-full rounded-lg border border-violet-300 bg-white px-2.5 py-1.5"
                />
              </div>
            </div>
          )}

          {activeSectorCode === "TEXTILE" && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl bg-rose-50/70 border border-rose-200 p-3 text-xs">
              <div>
                <label className="block font-semibold text-rose-900 mb-1">Floor Executive / Salesperson</label>
                <input
                  value={salesperson}
                  onChange={(e) => setSalesperson(e.target.value)}
                  placeholder="Counter Staff Name"
                  className="w-full rounded-lg border border-rose-300 bg-white px-2.5 py-1.5"
                />
              </div>
              <div>
                <label className="block font-semibold text-rose-900 mb-1">Exchange Window (Days)</label>
                <input
                  type="number"
                  min={0}
                  value={exchangeDays}
                  onChange={(e) => setExchangeDays(e.target.value)}
                  className="w-full rounded-lg border border-rose-300 bg-white px-2.5 py-1.5"
                />
              </div>
            </div>
          )}

          {activeSectorCode === "RETAIL" && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl bg-blue-50/70 border border-blue-200 p-3 text-xs">
              <div>
                <label className="block font-semibold text-blue-900 mb-1">POS Counter #</label>
                <input
                  value={counterNo}
                  onChange={(e) => setCounterNo(e.target.value)}
                  placeholder="1"
                  className="w-full rounded-lg border border-blue-300 bg-white px-2.5 py-1.5"
                />
              </div>
              <div className="flex items-end text-blue-800 pb-1.5">
                Loyalty points &amp; GST tax slabs are calculated automatically per Retail invoice.
              </div>
            </div>
          )}

          {/* Product Quick Picker */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 max-h-44 overflow-y-auto p-1">
            {filteredProducts.map((p) => {
              const branchStock = p.inventoryItems.find((i) => i.branchId === selectedBranchId);
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => addProductToCart(p)}
                  className="text-left rounded-xl border border-slate-200 hover:border-indigo-400 hover:bg-indigo-50/40 p-2.5 text-xs transition-colors"
                >
                  <div className="font-semibold text-slate-900 truncate">{p.name}</div>
                  <div className="text-[11px] font-mono text-slate-500">{p.sku}</div>
                  <div className="mt-1 flex items-center justify-between">
                    <span className="font-bold text-indigo-700">
                      {formatCurrency(p.sellingPrice, currency)}
                    </span>
                    <span className="text-[11px] text-slate-500">
                      Qty: {branchStock ? Number(branchStock.quantity) : "-"}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Cart Items */}
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-700">Invoice Line Items ({cart.length})</span>
            <button
              type="button"
              onClick={addCustomLineToCart}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 px-2.5 py-1 font-semibold text-blue-700"
            >
              <Plus className="w-3.5 h-3.5" /> Add Custom Charge / Room Tariff
            </button>
          </div>
          <div className="rounded-xl border border-slate-200 overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase border-b border-slate-200">
                <tr>
                  <th className="px-3 py-2">Item</th>
                  <th className="px-3 py-2 w-20">Qty</th>
                  <th className="px-3 py-2 w-24">Price</th>
                  {activeSectorCode === "ELECTRONICS" && <th className="px-3 py-2">Serial / Warranty</th>}
                  {activeSectorCode === "PHARMACY" && <th className="px-3 py-2">Batch</th>}
                  {activeSectorCode === "TEXTILE" && <th className="px-3 py-2">Size / Color</th>}
                  {activeSectorCode === "SERVICES" && <th className="px-3 py-2">Scope Note</th>}
                  <th className="px-3 py-2 text-right">Line Total</th>
                  <th className="px-3 py-2 w-10"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {cart.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-6 text-center text-slate-400">
                      Click products above or add a custom charge/room tariff to build this invoice.
                    </td>
                  </tr>
                ) : (
                  cart.map((line, idx) => {
                    const lineNet = Math.max(0, line.unitPrice * line.quantity - line.discountAmount);
                    const lineTotal = lineNet + (lineNet * line.taxRate) / 100;
                    return (
                      <tr key={line.key}>
                        <td className="px-3 py-2">
                          {line.productId === null ? (
                            <input
                              value={line.itemName}
                              onChange={(e) =>
                                setCart((prev) =>
                                  prev.map((c, i) => (i === idx ? { ...c, itemName: e.target.value } : c))
                                )
                              }
                              className="w-full rounded-lg border border-slate-300 px-2 py-1 font-medium text-slate-900"
                            />
                          ) : (
                            <div className="font-medium text-slate-900">{line.itemName}</div>
                          )}
                          <div className="text-[11px] text-slate-400 mt-0.5">
                            Tax {line.taxRate}% • {line.unit}
                          </div>
                        </td>
                        <td className="px-3 py-2">
                          <input
                            type="number"
                            min={1}
                            step="0.01"
                            value={line.quantity}
                            onChange={(e) => {
                              const q = Math.max(0.01, Number(e.target.value));
                              setCart((prev) =>
                                prev.map((c, i) => (i === idx ? { ...c, quantity: q } : c))
                              );
                            }}
                            className="w-16 rounded-lg border border-slate-300 px-2 py-1"
                          />
                        </td>
                        <td className="px-3 py-2">
                          <input
                            type="number"
                            min={0}
                            step="0.01"
                            value={line.unitPrice}
                            onChange={(e) => {
                              const pr = Math.max(0, Number(e.target.value));
                              setCart((prev) =>
                                prev.map((c, i) => (i === idx ? { ...c, unitPrice: pr } : c))
                              );
                            }}
                            className="w-24 rounded-lg border border-slate-300 px-2 py-1"
                          />
                        </td>
                        {activeSectorCode === "ELECTRONICS" && (
                          <td className="px-3 py-2">
                            <div className="flex gap-1">
                              <input
                                placeholder="Serial / IMEI"
                                value={line.serialNumber}
                                onChange={(e) =>
                                  setCart((prev) =>
                                    prev.map((c, i) =>
                                      i === idx ? { ...c, serialNumber: e.target.value } : c
                                    )
                                  )
                                }
                                className="w-24 rounded-lg border border-slate-300 px-2 py-1"
                              />
                              <input
                                type="number"
                                min={0}
                                placeholder="Mos"
                                value={line.warrantyMonths}
                                onChange={(e) =>
                                  setCart((prev) =>
                                    prev.map((c, i) =>
                                      i === idx
                                        ? { ...c, warrantyMonths: e.target.value === "" ? "" : Number(e.target.value) }
                                        : c
                                    )
                                  )
                                }
                                className="w-14 rounded-lg border border-slate-300 px-1.5 py-1"
                              />
                            </div>
                          </td>
                        )}
                        {activeSectorCode === "PHARMACY" && (
                          <td className="px-3 py-2">
                            <input
                              placeholder="Batch"
                              value={line.batchNumber}
                              onChange={(e) =>
                                setCart((prev) =>
                                  prev.map((c, i) =>
                                    i === idx ? { ...c, batchNumber: e.target.value } : c
                                  )
                                )
                              }
                              className="w-24 rounded-lg border border-slate-300 px-2 py-1"
                            />
                          </td>
                        )}
                        {activeSectorCode === "TEXTILE" && (
                          <td className="px-3 py-2">
                            <div className="flex gap-1">
                              <input
                                placeholder="Size"
                                value={line.size}
                                onChange={(e) =>
                                  setCart((prev) =>
                                    prev.map((c, i) => (i === idx ? { ...c, size: e.target.value } : c))
                                  )
                                }
                                className="w-14 rounded-lg border border-slate-300 px-1.5 py-1"
                              />
                              <input
                                placeholder="Color"
                                value={line.color}
                                onChange={(e) =>
                                  setCart((prev) =>
                                    prev.map((c, i) => (i === idx ? { ...c, color: e.target.value } : c))
                                  )
                                }
                                className="w-20 rounded-lg border border-slate-300 px-1.5 py-1"
                              />
                            </div>
                          </td>
                        )}
                        {activeSectorCode === "SERVICES" && (
                          <td className="px-3 py-2">
                            <input
                              placeholder="Deliverable note"
                              value={line.notes}
                              onChange={(e) =>
                                setCart((prev) =>
                                  prev.map((c, i) => (i === idx ? { ...c, notes: e.target.value } : c))
                                )
                              }
                              className="w-28 rounded-lg border border-slate-300 px-2 py-1"
                            />
                          </td>
                        )}
                        <td className="px-3 py-2 text-right font-semibold text-slate-900">
                          {formatCurrency(lineTotal, currency)}
                        </td>
                        <td className="px-3 py-2 text-right">
                          <button
                            type="button"
                            onClick={() => setCart((prev) => prev.filter((_, i) => i !== idx))}
                            className="text-rose-500 hover:text-rose-700"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Totals & Split Payment Collection */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
            <div className="space-y-3 rounded-xl bg-slate-50 border border-slate-200 p-4 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-900">Payment Collection (Split Supported)</span>
                {!isQuotation && (
                  <button
                    type="button"
                    onClick={() =>
                      setSplitPayments((prev) => [
                        ...prev,
                        { method: "CASH", amount: "", reference: "" },
                      ])
                    }
                    className="text-indigo-600 font-semibold hover:underline"
                  >
                    + Add Split
                  </button>
                )}
              </div>
              <label className="flex items-center gap-2 font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={isQuotation}
                  onChange={(e) => setIsQuotation(e.target.checked)}
                />
                Save as Quotation / Estimate (does not deduct stock)
              </label>

              {!isQuotation && (
                <div className="space-y-2">
                  {splitPayments.map((sp, idx) => (
                    <div key={idx} className="grid grid-cols-12 gap-1.5 items-center">
                      <select
                        value={sp.method}
                        onChange={(e) =>
                          setSplitPayments((prev) =>
                            prev.map((row, i) =>
                              i === idx
                                ? {
                                    ...row,
                                    method: e.target.value as "CASH" | "CARD" | "UPI" | "BANK_TRANSFER",
                                  }
                                : row
                            )
                          )
                        }
                        className="col-span-4 rounded-lg border border-slate-300 bg-white px-2 py-1.5"
                      >
                        <option value="UPI">UPI</option>
                        <option value="CASH">Cash</option>
                        <option value="CARD">Card</option>
                        <option value="BANK_TRANSFER">Bank</option>
                      </select>
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        placeholder={splitPayments.length === 1 ? String(totals.grandTotal) : "Amount"}
                        value={sp.amount}
                        onChange={(e) =>
                          setSplitPayments((prev) =>
                            prev.map((row, i) => (i === idx ? { ...row, amount: e.target.value } : row))
                          )
                        }
                        className="col-span-4 rounded-lg border border-slate-300 bg-white px-2 py-1.5"
                      />
                      <input
                        placeholder="Ref"
                        value={sp.reference}
                        onChange={(e) =>
                          setSplitPayments((prev) =>
                            prev.map((row, i) => (i === idx ? { ...row, reference: e.target.value } : row))
                          )
                        }
                        className="col-span-3 rounded-lg border border-slate-300 bg-white px-2 py-1.5"
                      />
                      {splitPayments.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setSplitPayments((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="col-span-1 text-rose-500 text-center"
                        >
                          ×
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}

              <input
                placeholder="Invoice Notes (optional)"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
              />
            </div>

            <div className="rounded-xl bg-slate-950 text-white p-4 space-y-2 text-xs">
              <div className="flex justify-between text-slate-400">
                <span>Subtotal</span>
                <span>{formatCurrency(totals.subtotal, currency)}</span>
              </div>
              <div className="flex justify-between items-center text-slate-400">
                <span>Invoice Discount</span>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={discountTotal}
                  onChange={(e) => setDiscountTotal(Number(e.target.value))}
                  className="w-24 rounded bg-slate-900 border border-slate-700 px-2 py-1 text-right text-white"
                />
              </div>
              <div className="flex justify-between text-slate-400">
                <span>Tax Total</span>
                <span>{formatCurrency(totals.taxTotal, currency)}</span>
              </div>
              {serviceCharge > 0 && (
                <div className="flex justify-between text-slate-400">
                  <span>Service Charge</span>
                  <span>{formatCurrency(serviceCharge, currency)}</span>
                </div>
              )}
              <div className="pt-2 border-t border-slate-800 flex justify-between text-base font-bold">
                <span>Grand Total</span>
                <span>{formatCurrency(totals.grandTotal, currency)}</span>
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setPosOpen(false)}
              className="px-4 py-2 rounded-xl border border-slate-300 text-sm font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || cart.length === 0}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 disabled:opacity-60"
            >
              <Receipt className="w-4 h-4" />
              {submitting ? "Saving..." : isQuotation ? "Save Quotation" : "Issue Invoice"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Receipt / Invoice Detail Modal */}
      <Modal
        open={!!detailInvoice}
        onClose={() => setDetailInvoice(null)}
        title={detailInvoice ? `Invoice Preview — ${detailInvoice.invoiceNumber}` : ""}
        subtitle={detailInvoice ? `${detailInvoice.shop.name} • ${detailInvoice.sectorCode}` : undefined}
        maxWidth="4xl"
        printable
      >
        {detailInvoice && (
          <div className="space-y-4 text-sm">
            <div className="no-print flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200/80">
              <div className="inline-flex rounded-xl bg-slate-100 p-1 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setReceiptMode("A4")}
                  className={`px-3.5 py-1.5 rounded-lg transition-all ${
                    receiptMode === "A4" ? "bg-white text-slate-900 shadow-xs" : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  A4 Tax Invoice
                </button>
                <button
                  type="button"
                  onClick={() => setReceiptMode("THERMAL")}
                  className={`px-3.5 py-1.5 rounded-lg transition-all ${
                    receiptMode === "THERMAL" ? "bg-white text-slate-900 shadow-xs" : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  80mm Thermal POS
                </button>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const summary = `${detailInvoice.tenant.name} — ${detailInvoice.invoiceNumber}\nStatus: ${detailInvoice.status}\nTotal: ${formatCurrency(detailInvoice.grandTotal, currency)}\nBalance Due: ${formatCurrency(detailInvoice.balanceDue, currency)}`;
                    void navigator.clipboard.writeText(summary);
                    notify("Receipt summary copied for WhatsApp / Email", "success");
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
                >
                  <Copy className="w-3.5 h-3.5" /> Copy Summary
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 text-xs font-semibold shadow-xs transition-colors"
                >
                  <Printer className="w-3.5 h-3.5" /> Print {receiptMode === "THERMAL" ? "80mm Receipt" : "A4 Invoice"}
                </button>
              </div>
            </div>

            <div className="print-sheet-wrap rounded-2xl bg-slate-100/70 p-2 sm:p-4">
              <SectorInvoiceTemplate
                invoice={detailInvoice}
                mode={receiptMode}
                currency={currency}
              />
            </div>
          </div>
        )}
      </Modal>

      {/* Record Payment Modal */}
      <Modal
        open={!!paymentModalInvoice}
        onClose={() => setPaymentModalInvoice(null)}
        title={paymentModalInvoice ? `Collect Payment: ${paymentModalInvoice.invoiceNumber}` : ""}
        maxWidth="md"
      >
        <form onSubmit={handleRecordPayment} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Amount</label>
            <input
              type="number"
              step="0.01"
              required
              value={newPaymentAmount}
              onChange={(e) => setNewPaymentAmount(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Method</label>
            <select
              value={newPaymentMethod}
              onChange={(e) =>
                setNewPaymentMethod(e.target.value as "CASH" | "CARD" | "UPI" | "BANK_TRANSFER")
              }
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option value="UPI">UPI</option>
              <option value="CASH">Cash</option>
              <option value="CARD">Card</option>
              <option value="BANK_TRANSFER">Bank Transfer</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Reference</label>
            <input
              value={newPaymentRef}
              onChange={(e) => setNewPaymentRef(e.target.value)}
              placeholder="TXN / UTR #"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setPaymentModalInvoice(null)}
              className="px-4 py-2 rounded-xl border border-slate-300 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-semibold"
            >
              {submitting ? "Saving..." : "Record Payment"}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={!!refundTarget}
        onClose={() => setRefundTarget(null)}
        onConfirm={handleRefund}
        title="Refund & Restock Invoice?"
        description={`Refunding ${refundTarget?.invoiceNumber} will mark it as REFUNDED and restore sold quantities back to branch inventory.`}
        confirmLabel="Confirm Refund"
        loading={submitting}
      />
    </div>
  );
}
