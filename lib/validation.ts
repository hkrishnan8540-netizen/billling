import { z } from "zod";
import { UserRole } from "@prisma/client";
import { ALL_PERMISSIONS } from "@/lib/constants";

export const loginSchema = z.object({
  email: z.string().trim().email("Valid email is required").toLowerCase(),
  password: z.string().min(6, "Password must be at least 6 characters"),
  totpCode: z.string().trim().optional(),
});

export const resetPasswordSchema = z.object({
  currentPassword: z.string().min(1).optional(),
  newPassword: z.string().min(8, "New password must be at least 8 characters"),
});

export const createSectorSchema = z.object({
  code: z.string().trim().min(2).max(32).regex(/^[A-Z0-9_]+$/, "Uppercase letters, numbers, underscores only"),
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(400).optional().nullable(),
  icon: z.string().trim().min(2).max(40).default("Store"),
  isActive: z.boolean().default(true),
  modules: z.array(z.string().trim().min(1)).default([]),
});

export const updateSectorSchema = createSectorSchema.partial().omit({ code: true });

export const subscriptionPlanSchema = z.object({
  code: z.string().trim().min(2).max(32).regex(/^[A-Z0-9_]+$/, "Uppercase letters, numbers, underscores only"),
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(400).optional().nullable(),
  isActive: z.boolean().default(true),
  isPublic: z.boolean().default(true),
  monthlyPrice: z.coerce.number().min(0),
  quarterlyPrice: z.coerce.number().min(0).optional().nullable(),
  halfYearlyPrice: z.coerce.number().min(0).optional().nullable(),
  yearlyPrice: z.coerce.number().min(0),
  durationDays: z.coerce.number().int().min(1).max(3650).default(30),
  maxInvoicesPerMonth: z.coerce.number().int().min(-1),
  maxProducts: z.coerce.number().int().min(-1),
  maxStorageMb: z.coerce.number().int().min(-1),
  advancedFeatures: z.array(z.string()).default([]),
  allowOverage: z.boolean().default(false),
  overageInvoicePrice: z.coerce.number().min(0).default(0),
  overageProductPrice: z.coerce.number().min(0).default(0),
  overageStorageMbPrice: z.coerce.number().min(0).default(0),
});

export const createClientSchema = z.object({
  businessName: z.string().trim().min(2).max(120),
  legalName: z.string().trim().max(150).optional().nullable(),
  taxId: z.string().trim().max(50).optional().nullable(),
  email: z.string().trim().email().toLowerCase(),
  phone: z.string().trim().max(30).optional().nullable(),
  address: z.string().trim().max(300).optional().nullable(),
  currency: z.string().trim().min(3).max(5).default("INR"),
  primarySectorId: z.string().min(1),
  sectorIds: z.array(z.string().min(1)).optional(),
  planId: z.string().min(1),
  billingCycle: z.enum(["MONTHLY", "QUARTERLY", "HALF_YEARLY", "YEARLY", "CUSTOM"]).default("MONTHLY"),
  durationDays: z.coerce.number().int().min(1).max(3650).optional().nullable(),
  clientMaxShops: z.coerce.number().int().min(-1).optional().nullable(),
  clientMaxBranches: z.coerce.number().int().min(-1).optional().nullable(),
  clientMaxEmployees: z.coerce.number().int().min(-1).optional().nullable(),
  ownerName: z.string().trim().min(2).max(100),
  ownerEmail: z.string().trim().email().toLowerCase(),
  ownerPassword: z.string().min(8, "Owner password must be at least 8 characters"),
  requirePasswordReset: z.boolean().default(true),
  initialShopName: z.string().trim().min(2).max(100).optional(),
  initialBranchName: z.string().trim().min(2).max(100).optional(),
});

export const updateClientSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  legalName: z.string().trim().max(150).optional().nullable(),
  taxId: z.string().trim().max(50).optional().nullable(),
  email: z.string().trim().email().toLowerCase().optional(),
  phone: z.string().trim().max(30).optional().nullable(),
  address: z.string().trim().max(300).optional().nullable(),
  currency: z.string().trim().min(3).max(5).optional(),
  status: z.enum(["TRIAL", "ACTIVE", "EXPIRING_SOON", "EXPIRED", "SUSPENDED", "CANCELLED"]).optional(),
  primarySectorId: z.string().min(1).optional(),
  maxShops: z.coerce.number().int().min(-1).optional(),
  maxBranches: z.coerce.number().int().min(-1).optional(),
  maxEmployees: z.coerce.number().int().min(-1).optional(),
  sectorAssignments: z
    .array(
      z.object({
        sectorId: z.string().min(1),
        isPrimary: z.boolean().default(false),
        enabledModules: z.array(z.string()).default([]),
      })
    )
    .optional(),
});

export const manageSubscriptionSchema = z.object({
  action: z.enum([
    "CHANGE_PLAN",
    "RENEW",
    "SUSPEND",
    "ACTIVATE",
    "EXPIRE",
    "EXTEND",
    "UPDATE_LIMITS",
    "GENERATE_BILL",
  ]),
  planId: z.string().optional(),
  billingCycle: z.enum(["MONTHLY", "QUARTERLY", "HALF_YEARLY", "YEARLY", "CUSTOM"]).optional(),
  durationDays: z.coerce.number().int().min(1).max(3650).nullable().optional(),
  extendDays: z.coerce.number().int().min(1).max(365).optional(),
  customMaxInvoices: z.coerce.number().int().min(-1).nullable().optional(),
  customMaxProducts: z.coerce.number().int().min(-1).nullable().optional(),
  customMaxStorageMb: z.coerce.number().int().min(-1).nullable().optional(),
  allowOverageOverride: z.boolean().nullable().optional(),
  approvedOverage: z.boolean().optional(),
  notes: z.string().max(400).optional().nullable(),
});

export const platformSettingsSchema = z.object({
  platformName: z.string().trim().min(2).max(100),
  supportEmail: z.string().trim().email().toLowerCase(),
  defaultCurrency: z.string().trim().min(3).max(5),
  defaultTaxRate: z.coerce.number().min(0).max(100),
  invoicePrefix: z.string().trim().min(1).max(10),
  allowOverageDefault: z.boolean(),
  requireAdminMfa: z.boolean().default(false),
  maintenanceMode: z.boolean(),
});

export const shopSchema = z.object({
  name: z.string().trim().min(2).max(100),
  code: z.string().trim().min(2).max(20).toUpperCase(),
  sectorId: z.string().min(1),
  description: z.string().trim().max(300).optional().nullable(),
  phone: z.string().trim().max(30).optional().nullable(),
  email: z.string().trim().email().optional().nullable().or(z.literal("")),
  address: z.string().trim().max(300).optional().nullable(),
  taxNumber: z.string().trim().max(50).optional().nullable(),
  invoicePrefix: z.string().trim().min(1).max(12).default("INV"),
  isActive: z.boolean().default(true),
});

export const branchSchema = z.object({
  shopId: z.string().min(1),
  name: z.string().trim().min(2).max(100),
  code: z.string().trim().min(2).max(20).toUpperCase(),
  phone: z.string().trim().max(30).optional().nullable(),
  email: z.string().trim().email().optional().nullable().or(z.literal("")),
  address: z.string().trim().max(300).optional().nullable(),
  city: z.string().trim().max(80).optional().nullable(),
  state: z.string().trim().max(80).optional().nullable(),
  isHeadOffice: z.boolean().default(false),
  isActive: z.boolean().default(true),
});

const employeeRoleEnum = z.enum([
  UserRole.BRANCH_MANAGER,
  UserRole.CASHIER,
  UserRole.INVENTORY_STAFF,
  UserRole.ACCOUNTANT,
]);

export const createEmployeeSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  email: z.string().trim().email().toLowerCase(),
  phone: z.string().trim().max(30).optional().nullable(),
  password: z.string().min(8, "Password must be at least 8 characters"),
  role: employeeRoleEnum,
  customRoleId: z.string().optional().nullable(),
  mustResetPassword: z.boolean().default(true),
  permissions: z.array(z.enum(ALL_PERMISSIONS)).optional(),
  branchIds: z.array(z.string().min(1)).min(1, "Assign at least one branch"),
  primaryBranchId: z.string().optional(),
  isActive: z.boolean().default(true),
});

export const updateEmployeeSchema = z.object({
  fullName: z.string().trim().min(2).max(100).optional(),
  phone: z.string().trim().max(30).optional().nullable(),
  password: z.string().min(8).optional().or(z.literal("")),
  role: employeeRoleEnum.optional(),
  customRoleId: z.string().optional().nullable(),
  mustResetPassword: z.boolean().optional(),
  permissions: z.array(z.enum(ALL_PERMISSIONS)).optional(),
  branchIds: z.array(z.string().min(1)).min(1).optional(),
  primaryBranchId: z.string().optional(),
  isActive: z.boolean().optional(),
});

export const customRoleSchema = z.object({
  name: z.string().trim().min(2).max(60),
  description: z.string().trim().max(250).optional().nullable(),
  permissions: z.array(z.enum(ALL_PERMISSIONS)).min(1, "Select at least one permission"),
});

export const productSchema = z.object({
  shopId: z.string().optional().nullable(),
  sectorCode: z.string().trim().min(2).max(32),
  name: z.string().trim().min(1).max(150),
  sku: z.string().trim().min(1).max(50).toUpperCase(),
  barcode: z.string().trim().max(64).optional().nullable(),
  category: z.string().trim().min(1).max(80).default("General"),
  unit: z.string().trim().min(1).max(20).default("PCS"),
  size: z.string().trim().max(30).optional().nullable(),
  color: z.string().trim().max(40).optional().nullable(),
  variant: z.string().trim().max(60).optional().nullable(),
  costPrice: z.coerce.number().min(0),
  sellingPrice: z.coerce.number().min(0),
  wholesalePrice: z.coerce.number().min(0).optional().nullable(),
  minWholesaleQty: z.coerce.number().int().min(1).optional().nullable(),
  taxRate: z.coerce.number().min(0).max(100).default(0),
  lowStockThreshold: z.coerce.number().int().min(0).default(10),
  isActive: z.boolean().default(true),
  trackBatchExpiry: z.boolean().default(false),
  batchNumber: z.string().trim().max(60).optional().nullable(),
  expiryDate: z.string().optional().nullable(),
  requiresPrescription: z.boolean().default(false),
  trackSerial: z.boolean().default(false),
  warrantyMonths: z.coerce.number().int().min(0).optional().nullable(),
  sectorAttributes: z.record(z.string(), z.unknown()).optional().nullable(),
  initialBranchId: z.string().optional(),
  initialStockQty: z.coerce.number().min(0).optional(),
});

export const stockAdjustmentSchema = z.object({
  branchId: z.string().min(1),
  productId: z.string().min(1),
  type: z.enum(["IN", "OUT", "ADJUSTMENT"]),
  quantity: z.coerce.number().positive("Quantity must be greater than zero"),
  batchNumber: z.string().trim().max(60).optional().nullable(),
  expiryDate: z.string().optional().nullable(),
  rackLocation: z.string().trim().max(40).optional().nullable(),
  notes: z.string().trim().max(300).optional().nullable(),
});

export const customerSchema = z.object({
  name: z.string().trim().min(1).max(120),
  email: z.string().trim().email().optional().nullable().or(z.literal("")),
  phone: z.string().trim().max(30).optional().nullable(),
  address: z.string().trim().max(300).optional().nullable(),
  taxId: z.string().trim().max(50).optional().nullable(),
  customerType: z.enum(["RETAIL", "B2B", "PATIENT", "VIP"]).default("RETAIL"),
  creditLimit: z.coerce.number().min(0).default(0),
  notes: z.string().trim().max(300).optional().nullable(),
  isActive: z.boolean().default(true),
});

export const supplierSchema = z.object({
  name: z.string().trim().min(1).max(120),
  contactPerson: z.string().trim().max(100).optional().nullable(),
  email: z.string().trim().email().optional().nullable().or(z.literal("")),
  phone: z.string().trim().max(30).optional().nullable(),
  address: z.string().trim().max(300).optional().nullable(),
  taxId: z.string().trim().max(50).optional().nullable(),
  paymentTerms: z.string().trim().max(60).optional().nullable(),
  isActive: z.boolean().default(true),
});

export const purchaseOrderSchema = z.object({
  branchId: z.string().min(1),
  supplierId: z.string().min(1),
  status: z.enum(["DRAFT", "ORDERED", "RECEIVED"]).default("RECEIVED"),
  notes: z.string().trim().max(300).optional().nullable(),
  items: z
    .array(
      z.object({
        productId: z.string().min(1),
        quantity: z.coerce.number().positive(),
        unitCost: z.coerce.number().min(0),
        batchNumber: z.string().trim().max(60).optional().nullable(),
        expiryDate: z.string().optional().nullable(),
      })
    )
    .min(1),
});

export const createInvoiceSchema = z.object({
  branchId: z.string().min(1),
  customerId: z.string().optional().nullable(),
  sectorCode: z.string().trim().min(2).max(32),
  isQuotation: z.boolean().default(false),
  discountTotal: z.coerce.number().min(0).default(0),
  serviceCharge: z.coerce.number().min(0).default(0),
  dueDate: z.string().optional().nullable(),
  notes: z.string().trim().max(500).optional().nullable(),
  orderType: z.string().trim().max(30).optional().nullable(),
  tableNumber: z.string().trim().max(20).optional().nullable(),
  kotStatus: z.string().trim().max(20).optional().nullable(),
  doctorName: z.string().trim().max(100).optional().nullable(),
  prescriptionRef: z.string().trim().max(80).optional().nullable(),
  sectorData: z.record(z.string(), z.unknown()).optional().nullable(),
  items: z
    .array(
      z.object({
        productId: z.string().optional().nullable(),
        itemName: z.string().trim().min(1).max(150),
        sku: z.string().trim().max(50).optional().nullable(),
        quantity: z.coerce.number().positive(),
        unit: z.string().trim().max(20).default("PCS"),
        unitPrice: z.coerce.number().min(0),
        discountAmount: z.coerce.number().min(0).default(0),
        taxRate: z.coerce.number().min(0).max(100).default(0),
        size: z.string().trim().max(30).optional().nullable(),
        color: z.string().trim().max(40).optional().nullable(),
        variant: z.string().trim().max(60).optional().nullable(),
        serialNumber: z.string().trim().max(100).optional().nullable(),
        warrantyMonths: z.coerce.number().int().min(0).optional().nullable(),
        batchNumber: z.string().trim().max(60).optional().nullable(),
        expiryDate: z.string().optional().nullable(),
        notes: z.string().trim().max(200).optional().nullable(),
      })
    )
    .min(1, "At least one invoice line item is required"),
  payment: z
    .object({
      amount: z.coerce.number().min(0),
      method: z.enum(["CASH", "CARD", "UPI", "BANK_TRANSFER", "CREDIT_NOTE"]),
      reference: z.string().trim().max(100).optional().nullable(),
      notes: z.string().trim().max(200).optional().nullable(),
    })
    .optional(),
  payments: z
    .array(
      z.object({
        amount: z.coerce.number().positive(),
        method: z.enum(["CASH", "CARD", "UPI", "BANK_TRANSFER", "CREDIT_NOTE"]),
        reference: z.string().trim().max(100).optional().nullable(),
        notes: z.string().trim().max(200).optional().nullable(),
      })
    )
    .optional(),
});

export const expenseSchema = z.object({
  branchId: z.string().min(1),
  category: z.string().trim().min(2).max(60),
  title: z.string().trim().min(2).max(120),
  vendor: z.string().trim().max(100).optional().nullable(),
  amount: z.coerce.number().positive("Amount must be greater than zero"),
  paymentMethod: z.enum(["CASH", "CARD", "UPI", "BANK_TRANSFER", "CREDIT_NOTE"]).default("CASH"),
  expenseDate: z.string().optional().nullable(),
  notes: z.string().trim().max(300).optional().nullable(),
});

export const upgradeRequestSchema = z.object({
  requestedPlanId: z.string().min(1),
  billingCycle: z.enum(["MONTHLY", "QUARTERLY", "HALF_YEARLY", "YEARLY"]).default("MONTHLY"),
  approveOverage: z.boolean().default(false),
  notes: z.string().trim().max(400).optional().nullable(),
});

export const recordPaymentSchema = z.object({
  amount: z.coerce.number().positive("Payment amount must be positive"),
  method: z.enum(["CASH", "CARD", "UPI", "BANK_TRANSFER", "CREDIT_NOTE"]),
  reference: z.string().trim().max(100).optional().nullable(),
  notes: z.string().trim().max(200).optional().nullable(),
});
