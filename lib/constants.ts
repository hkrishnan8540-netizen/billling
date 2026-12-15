import { UserRole } from "@prisma/client";

export const ALL_PERMISSIONS = [
  "billing:create",
  "billing:refund",
  "products:manage",
  "inventory:manage",
  "customers:manage",
  "suppliers:manage",
  "expenses:manage",
  "reports:view",
  "employees:manage",
  "shops:manage",
  "settings:manage",
] as const;

export type Permission = (typeof ALL_PERMISSIONS)[number];

export const PERMISSION_LABELS: Record<Permission, string> = {
  "billing:create": "Create Invoices, Quotations & POS",
  "billing:refund": "Cancel, Refund & Credit Notes",
  "products:manage": "Manage Products & Variants",
  "inventory:manage": "Adjust Stock & Receive Purchases",
  "customers:manage": "Manage Customers & Credit",
  "suppliers:manage": "Manage Suppliers & Purchase Orders",
  "expenses:manage": "Record & Manage Branch Expenses",
  "reports:view": "View Financial & Usage Reports",
  "employees:manage": "Manage Employees & Custom Roles",
  "shops:manage": "Manage Shops & Branches",
  "settings:manage": "Manage Business Settings",
};

export const DEFAULT_ROLE_PERMISSIONS: Record<UserRole, Permission[]> = {
  SUPER_ADMIN: [...ALL_PERMISSIONS],
  CLIENT_OWNER: [...ALL_PERMISSIONS],
  BRANCH_MANAGER: [
    "billing:create",
    "billing:refund",
    "products:manage",
    "inventory:manage",
    "customers:manage",
    "suppliers:manage",
    "expenses:manage",
    "reports:view",
  ],
  CASHIER: ["billing:create", "customers:manage"],
  INVENTORY_STAFF: ["products:manage", "inventory:manage", "suppliers:manage"],
  ACCOUNTANT: ["reports:view", "billing:refund", "customers:manage", "suppliers:manage", "expenses:manage"],
};

export const ROLE_LABELS: Record<UserRole, string> = {
  SUPER_ADMIN: "Super Admin",
  CLIENT_OWNER: "Business Owner",
  BRANCH_MANAGER: "Branch Manager",
  CASHIER: "Cashier",
  INVENTORY_STAFF: "Inventory Staff",
  ACCOUNTANT: "Accountant",
};

export interface SectorModuleDef {
  code: string;
  name: string;
  description: string;
}

export const SECTOR_MODULES_CATALOG: Record<string, SectorModuleDef[]> = {
  RETAIL: [
    { code: "pos_billing", name: "Fast POS Billing", description: "Barcode/SKU checkout with multi-payment split" },
    { code: "loyalty_points", name: "Customer Loyalty", description: "Earn & track customer loyalty points" },
    { code: "discounts_tax", name: "GST / Tax Slabs", description: "Line-item discounts and automated tax calculation" },
    { code: "returns_exchange", name: "Returns & Refunds", description: "Invoice returns with automatic stock restock" },
  ],
  PHARMACY: [
    { code: "pos_billing", name: "Pharmacy Counter POS", description: "Fast medicine billing with unit/strip pricing" },
    { code: "batch_expiry", name: "Batch & Expiry Tracking", description: "Track batch numbers and near-expiry alerts" },
    { code: "prescription_rx", name: "Prescription & Doctor Ref", description: "Capture doctor name & Rx reference on invoices" },
    { code: "returns_exchange", name: "Medicine Returns", description: "Return & restock eligible batches" },
  ],
  RESTAURANT: [
    { code: "pos_billing", name: "Table & Counter Billing", description: "Dine-in, takeaway, delivery, and room service billing" },
    { code: "kot_tables", name: "KOT & Table Tracking", description: "Table numbers and kitchen order ticket status" },
    { code: "lodge_rooms", name: "Lodge & Room Stay Billing", description: "Room allocation, check-in/check-out nights, guest ID, and room tariff folios" },
    { code: "service_charge", name: "Service Charge & Modifiers", description: "Configurable service charge and item notes" },
  ],
  ELECTRONICS: [
    { code: "pos_billing", name: "Retail & Gadget Billing", description: "High-value SKU billing with serial capture" },
    { code: "serial_warranty", name: "Serial / IMEI & Warranty", description: "Record IMEI/Serial numbers and warranty months" },
    { code: "repair_jobs", name: "Service & Repair Ref", description: "Link invoices to repair/service tickets" },
  ],
  WHOLESALE: [
    { code: "bulk_invoicing", name: "B2B Bulk Invoicing", description: "Tiered wholesale pricing above min order qty" },
    { code: "credit_ledger", name: "B2B Credit & Due Ledger", description: "Credit limits, Net terms, and partial payments" },
    { code: "po_restock", name: "Supplier Purchase Orders", description: "Multi-item PO receiving into branch stock" },
  ],
  SERVICES: [
    { code: "service_billing", name: "Time & Milestone Billing", description: "Hourly/retainer service invoicing" },
    { code: "quotations", name: "Quotations & Estimates", description: "Send quotes and convert to finalized invoices" },
    { code: "credit_ledger", name: "Client Receivables", description: "Due dates and partial payment tracking" },
    { code: "project_ref", name: "Engagement References", description: "Project titles and billing period metadata" },
  ],
  TEXTILE: [
    { code: "pos_billing", name: "Apparel POS Billing", description: "Fast size/color/variant barcode billing" },
    { code: "variants_size_color", name: "Size, Color & Variant Matrix", description: "Track apparel size, color, and fabric variants" },
    { code: "discounts_tax", name: "Seasonal Discounts & GST", description: "Line-item discounts and apparel tax slabs" },
    { code: "returns_exchange", name: "Size Exchange & Returns", description: "Auditable exchange and credit-note returns" },
  ],
};

export const ADVANCED_FEATURES_CATALOG = [
  { code: "MULTI_BRANCH_TRANSFER", label: "Multi-Branch Operations" },
  { code: "ADVANCED_REPORTS", label: "Advanced Analytics & Profit Reports" },
  { code: "CUSTOM_ROLES", label: "Granular Employee Permissions" },
  { code: "CREDIT_LEDGER", label: "B2B Credit Limit & Ledger" },
  { code: "AUDIT_EXPORT", label: "Audit Trail & Data Export" },
  { code: "API_ACCESS", label: "REST API Access" },
] as const;

export function formatCurrency(amount: number | string, currency = "INR"): string {
  const num = typeof amount === "string" ? Number(amount) : amount;
  const safe = Number.isFinite(num) ? num : 0;
  try {
    return new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en-US", {
      style: "currency",
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(safe);
  } catch {
    return `${currency} ${safe.toFixed(2)}`;
  }
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}
