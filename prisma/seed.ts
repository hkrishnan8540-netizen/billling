import { Prisma, PrismaClient, UserRole, BillingCycle, TenantStatus, SubscriptionStatus, CustomerType, InvoiceStatus, PaymentMethod, StockMovementType, PurchaseOrderStatus, BillingRecordStatus } from "@prisma/client";
import bcrypt from "bcryptjs";
import { DEFAULT_ROLE_PERMISSIONS, SECTOR_MODULES_CATALOG } from "../lib/constants";

const prisma = new PrismaClient();

async function ensureUser(data: {
  email: string;
  passwordHash: string;
  fullName: string;
  phone?: string;
  role: UserRole;
  tenantId?: string | null;
}) {
  const existing = await prisma.user.findUnique({ where: { email: data.email } });
  if (existing) return existing;
  return prisma.user.create({
    data: {
      email: data.email,
      passwordHash: data.passwordHash,
      fullName: data.fullName,
      phone: data.phone ?? null,
      role: data.role,
      tenantId: data.tenantId ?? null,
      permissions: DEFAULT_ROLE_PERMISSIONS[data.role],
      isActive: true,
    },
  });
}

async function main() {
  console.log("Seeding NexBill Multi-Sector Billing SaaS database...");

  // 1. Platform Settings
  await prisma.platformSetting.upsert({
    where: { id: "default" },
    update: {},
    create: {
      id: "default",
      platformName: "NexBill SaaS",
      supportEmail: "support@nexbill.io",
      defaultCurrency: "INR",
      defaultTaxRate: 18.0,
      invoicePrefix: "INV",
      allowOverageDefault: true,
      maintenanceMode: false,
    },
  });

  // 2. Business Sectors
  const sectorDefs = [
    {
      code: "RETAIL",
      name: "Retail & Supermarket",
      description: "Fast POS counter checkout, barcodes, GST tax slabs, loyalty points, and returns.",
      icon: "ShoppingBag",
      modules: SECTOR_MODULES_CATALOG.RETAIL.map((m) => m.code),
    },
    {
      code: "PHARMACY",
      name: "Pharmacy & Healthcare",
      description: "Batch & expiry tracking, prescription/doctor references, and near-expiry alerts.",
      icon: "Pill",
      modules: SECTOR_MODULES_CATALOG.PHARMACY.map((m) => m.code),
    },
    {
      code: "RESTAURANT",
      name: "Restaurant, Cafe & Lodge",
      description: "Dine-in table & KOT tracking, takeaway/delivery, lodge room stays, room service, and service charges.",
      icon: "UtensilsCrossed",
      modules: SECTOR_MODULES_CATALOG.RESTAURANT.map((m) => m.code),
    },
    {
      code: "ELECTRONICS",
      name: "Electronics & Repair",
      description: "Serial/IMEI tracking, warranty period capture, and service ticket references.",
      icon: "Cpu",
      modules: SECTOR_MODULES_CATALOG.ELECTRONICS.map((m) => m.code),
    },
    {
      code: "WHOLESALE",
      name: "Wholesale & Distribution",
      description: "Tiered bulk pricing, B2B credit limits, Net terms, and supplier purchase orders.",
      icon: "Boxes",
      modules: SECTOR_MODULES_CATALOG.WHOLESALE.map((m) => m.code),
    },
    {
      code: "SERVICES",
      name: "Services & Consulting",
      description: "Hourly/retainer service billing, quotations, client receivables, and engagements.",
      icon: "Briefcase",
      modules: SECTOR_MODULES_CATALOG.SERVICES.map((m) => m.code),
    },
    {
      code: "TEXTILE",
      name: "Textile & Apparel",
      description: "Size, colour and variant-based apparel inventory with exchanges and seasonal GST.",
      icon: "Shirt",
      modules: SECTOR_MODULES_CATALOG.TEXTILE.map((m) => m.code),
    },
  ];

  const sectorMap: Record<string, { id: string; code: string; modules: string[] }> = {};
  for (const s of sectorDefs) {
    const record = await prisma.businessSector.upsert({
      where: { code: s.code },
      update: {
        name: s.name,
        description: s.description,
        modulesJson: s.modules,
        fieldsSchemaJson: { modules: SECTOR_MODULES_CATALOG[s.code] ?? [] } as unknown as Prisma.InputJsonValue,
      },
      create: {
        code: s.code,
        name: s.name,
        description: s.description,
        icon: s.icon,
        isActive: true,
        modulesJson: s.modules,
        fieldsSchemaJson: { modules: SECTOR_MODULES_CATALOG[s.code] ?? [] } as unknown as Prisma.InputJsonValue,
      },
    });
    sectorMap[s.code] = { id: record.id, code: record.code, modules: s.modules };
  }

  // 3. Subscription Plans (Exactly 4 Usage-Based Plans: Trial, Starter, Growth, Enterprise)
  const plansDef = [
    {
      code: "TRIAL",
      name: "Free Trial",
      description: "14-day sandbox with core POS, inventory, and sector billing.",
      isActive: true,
      isPublic: true,
      monthlyPrice: 0,
      quarterlyPrice: 0,
      halfYearlyPrice: 0,
      yearlyPrice: 0,
      durationDays: 14,
      maxInvoicesPerMonth: 100,
      maxProducts: 100,
      maxStorageMb: 256,
      advancedFeatures: [],
      allowOverage: false,
      overageInvoicePrice: 0,
      overageProductPrice: 0,
      overageStorageMbPrice: 0,
    },
    {
      code: "STARTER",
      name: "Starter",
      description: "Pay-as-you-bill tier for retail counters, cafes, and single-branch clinics.",
      isActive: true,
      isPublic: true,
      monthlyPrice: 999,
      quarterlyPrice: 2799,
      halfYearlyPrice: 5399,
      yearlyPrice: 9990,
      durationDays: 30,
      maxInvoicesPerMonth: 1000,
      maxProducts: 500,
      maxStorageMb: 512,
      advancedFeatures: ["CREDIT_LEDGER"],
      allowOverage: true,
      overageInvoicePrice: 1.5,
      overageProductPrice: 1.0,
      overageStorageMbPrice: 0.5,
    },
    {
      code: "GROWTH",
      name: "Growth",
      description: "Usage-metered scale plan for growing multi-branch businesses with lower overage rates.",
      isActive: true,
      isPublic: true,
      monthlyPrice: 2999,
      quarterlyPrice: 8399,
      halfYearlyPrice: 16199,
      yearlyPrice: 29990,
      durationDays: 30,
      maxInvoicesPerMonth: 5000,
      maxProducts: 2500,
      maxStorageMb: 2048,
      advancedFeatures: ["MULTI_BRANCH_TRANSFER", "ADVANCED_REPORTS", "CUSTOM_ROLES", "CREDIT_LEDGER"],
      allowOverage: true,
      overageInvoicePrice: 1.0,
      overageProductPrice: 0.5,
      overageStorageMbPrice: 0.25,
    },
    {
      code: "ENTERPRISE",
      name: "Enterprise",
      description: "High-volume metered billing with API access, audit export, and lowest unit overage.",
      isActive: true,
      isPublic: true,
      monthlyPrice: 7999,
      quarterlyPrice: 22399,
      halfYearlyPrice: 43199,
      yearlyPrice: 79990,
      durationDays: 30,
      maxInvoicesPerMonth: 25000,
      maxProducts: 20000,
      maxStorageMb: 10240,
      advancedFeatures: [
        "MULTI_BRANCH_TRANSFER",
        "ADVANCED_REPORTS",
        "CUSTOM_ROLES",
        "CREDIT_LEDGER",
        "AUDIT_EXPORT",
        "API_ACCESS",
      ],
      allowOverage: true,
      overageInvoicePrice: 0.5,
      overageProductPrice: 0.25,
      overageStorageMbPrice: 0.1,
    },
  ];

  const planMap: Record<string, { id: string; monthlyPrice: number }> = {};
  for (const p of plansDef) {
    const rec = await prisma.subscriptionPlan.upsert({
      where: { code: p.code },
      update: {
        name: p.name,
        description: p.description,
        isActive: p.isActive,
        isPublic: p.isPublic,
        monthlyPrice: p.monthlyPrice,
        quarterlyPrice: p.quarterlyPrice,
        halfYearlyPrice: p.halfYearlyPrice,
        yearlyPrice: p.yearlyPrice,
        durationDays: p.durationDays,
        maxInvoicesPerMonth: p.maxInvoicesPerMonth,
        maxProducts: p.maxProducts,
        maxStorageMb: p.maxStorageMb,
        advancedFeatures: p.advancedFeatures,
        allowOverage: p.allowOverage,
        overageInvoicePrice: p.overageInvoicePrice,
        overageProductPrice: p.overageProductPrice,
        overageStorageMbPrice: p.overageStorageMbPrice,
      },
      create: p,
    });
    planMap[p.code] = { id: rec.id, monthlyPrice: Number(rec.monthlyPrice) };
  }

  // Migrate any legacy plans (e.g., BASIC/STANDARD/PREMIUM) into the 4 canonical plans and remove extras
  const legacyMapping: Record<string, string> = {
    BASIC: planMap.STARTER.id,
    STANDARD: planMap.GROWTH.id,
    PREMIUM: planMap.ENTERPRISE.id,
  };
  for (const [legacyCode, targetPlanId] of Object.entries(legacyMapping)) {
    const legacyPlan = await prisma.subscriptionPlan.findUnique({ where: { code: legacyCode } });
    if (legacyPlan) {
      await prisma.tenantSubscription.updateMany({
        where: { planId: legacyPlan.id },
        data: { planId: targetPlanId },
      });
      await prisma.subscriptionUpgradeRequest.updateMany({
        where: { requestedPlanId: legacyPlan.id },
        data: { requestedPlanId: targetPlanId },
      });
      await prisma.subscriptionPlan.delete({ where: { id: legacyPlan.id } });
    }
  }
  await prisma.subscriptionPlan.deleteMany({
    where: {
      code: { notIn: ["TRIAL", "STARTER", "GROWTH", "ENTERPRISE"] },
      subscriptions: { none: {} },
      upgradeRequests: { none: {} },
    },
  });

  // Password hashes
  const adminHash = await bcrypt.hash("Admin@12345", 10);
  const ownerHash = await bcrypt.hash("Owner@12345", 10);
  const staffHash = await bcrypt.hash("Staff@12345", 10);

  // 4. Super Admin
  const superAdmin = await ensureUser({
    email: "superadmin@nexbill.io",
    passwordHash: adminHash,
    fullName: "Platform Super Admin",
    phone: "+91-9800000001",
    role: UserRole.SUPER_ADMIN,
    tenantId: null,
  });

  const now = new Date();
  const periodStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const periodEnd = new Date(now.getFullYear(), now.getMonth() + 1, 1);

  // Helper to seed a tenant with realistic records
  async function seedTenant(config: {
    slug: string;
    name: string;
    legalName: string;
    taxId: string;
    email: string;
    phone: string;
    address: string;
    status: TenantStatus;
    primarySector: string;
    extraSectors?: string[];
    planCode: string;
    subStatus: SubscriptionStatus;
    storageUsedMb: number;
    maxShops?: number;
    maxBranches?: number;
    maxEmployees?: number;
    ownerEmail: string;
    ownerName: string;
    shops: Array<{
      code: string;
      name: string;
      sectorCode: string;
      invoicePrefix: string;
      branches: Array<{ code: string; name: string; city: string; isHeadOffice: boolean }>;
    }>;
    employees: Array<{
      email: string;
      fullName: string;
      role: UserRole;
      branchCode: string;
    }>;
    products: Array<{
      sku: string;
      barcode?: string;
      name: string;
      category: string;
      unit: string;
      sectorCode: string;
      costPrice: number;
      sellingPrice: number;
      wholesalePrice?: number;
      minWholesaleQty?: number;
      taxRate: number;
      qty: number;
      trackBatchExpiry?: boolean;
      batchNumber?: string;
      expiryDaysFromNow?: number;
      requiresPrescription?: boolean;
      trackSerial?: boolean;
      warrantyMonths?: number;
    }>;
    customers: Array<{ name: string; email: string; phone: string; type: CustomerType; creditLimit?: number }>;
    suppliers: Array<{ name: string; contact: string; email: string; phone: string; terms: string }>;
  }) {
    const existingTenant = await prisma.tenant.findUnique({ where: { slug: config.slug } });
    if (existingTenant) return existingTenant;

    const primarySec = sectorMap[config.primarySector];
    const plan = planMap[config.planCode];

    const tenant = await prisma.tenant.create({
      data: {
        name: config.name,
        slug: config.slug,
        legalName: config.legalName,
        taxId: config.taxId,
        email: config.email,
        phone: config.phone,
        address: config.address,
        currency: "INR",
        onboardingCompleted: true,
        status: config.status,
        maxShops: config.maxShops ?? -1,
        maxBranches: config.maxBranches ?? -1,
        maxEmployees: config.maxEmployees ?? -1,
        storageUsedMb: config.storageUsedMb,
        primarySectorId: primarySec.id,
      },
    });

    // Sector assignments
    const allSectorCodes = [config.primarySector, ...(config.extraSectors ?? [])];
    for (const sc of allSectorCodes) {
      const sec = sectorMap[sc];
      await prisma.tenantSector.create({
        data: {
          tenantId: tenant.id,
          sectorId: sec.id,
          enabledModulesJson: sec.modules,
          isPrimary: sc === config.primarySector,
        },
      });
    }

    // Subscription
    const subscription = await prisma.tenantSubscription.create({
      data: {
        tenantId: tenant.id,
        planId: plan.id,
        billingCycle: BillingCycle.MONTHLY,
        status: config.subStatus,
        currentPeriodStart: periodStart,
        currentPeriodEnd: periodEnd,
        autoRenew: true,
        approvedOverage: ["STARTER", "GROWTH", "ENTERPRISE"].includes(config.planCode),
        baseAmount: plan.monthlyPrice,
        overageAmount: 0,
      },
    });

    await prisma.subscriptionBillingRecord.create({
      data: {
        tenantId: tenant.id,
        subscriptionId: subscription.id,
        periodStart,
        periodEnd,
        baseCharge: plan.monthlyPrice,
        overageCharge: 0,
        totalAmount: plan.monthlyPrice,
        status: plan.monthlyPrice > 0 ? BillingRecordStatus.PAID : BillingRecordStatus.PAID,
        paidAt: periodStart,
        reference: `SUB-${config.slug.toUpperCase()}-001`,
        usageSnapshotJson: { note: "Initial cycle billing" },
      },
    });

    // Owner
    const owner = await ensureUser({
      email: config.ownerEmail,
      passwordHash: ownerHash,
      fullName: config.ownerName,
      phone: config.phone,
      role: UserRole.CLIENT_OWNER,
      tenantId: tenant.id,
    });

    // Shops & Branches
    const branchByCode: Record<string, { id: string; shopId: string; code: string; invoicePrefix: string }> = {};
    for (const s of config.shops) {
      const shop = await prisma.shop.create({
        data: {
          tenantId: tenant.id,
          sectorId: sectorMap[s.sectorCode].id,
          name: s.name,
          code: s.code,
          phone: config.phone,
          email: config.email,
          address: config.address,
          taxNumber: config.taxId,
          invoicePrefix: s.invoicePrefix,
          isActive: true,
        },
      });
      for (const b of s.branches) {
        const branch = await prisma.branch.create({
          data: {
            tenantId: tenant.id,
            shopId: shop.id,
            name: b.name,
            code: b.code,
            phone: config.phone,
            address: `${b.city} Commercial Zone`,
            city: b.city,
            isHeadOffice: b.isHeadOffice,
            isActive: true,
          },
        });
        branchByCode[b.code] = { id: branch.id, shopId: shop.id, code: b.code, invoicePrefix: s.invoicePrefix };
      }
    }

    // Employees
    for (const emp of config.employees) {
      const user = await ensureUser({
        email: emp.email,
        passwordHash: staffHash,
        fullName: emp.fullName,
        role: emp.role,
        tenantId: tenant.id,
      });
      const br = branchByCode[emp.branchCode];
      if (br) {
        await prisma.employeeBranchAccess.create({
          data: {
            tenantId: tenant.id,
            userId: user.id,
            shopId: br.shopId,
            branchId: br.id,
            isPrimary: true,
          },
        });
      }
    }

    // Products + Inventory for every branch
    const branchList = Object.values(branchByCode);
    const createdProducts = [];
    for (const p of config.products) {
      const expiryDate =
        p.expiryDaysFromNow !== undefined
          ? new Date(Date.now() + p.expiryDaysFromNow * 24 * 60 * 60 * 1000)
          : null;
      const prod = await prisma.product.create({
        data: {
          tenantId: tenant.id,
          sectorCode: p.sectorCode,
          name: p.name,
          sku: p.sku,
          barcode: p.barcode ?? null,
          category: p.category,
          unit: p.unit,
          costPrice: p.costPrice,
          sellingPrice: p.sellingPrice,
          wholesalePrice: p.wholesalePrice ?? null,
          minWholesaleQty: p.minWholesaleQty ?? null,
          taxRate: p.taxRate,
          lowStockThreshold: 12,
          isActive: true,
          trackBatchExpiry: p.trackBatchExpiry ?? false,
          batchNumber: p.batchNumber ?? null,
          expiryDate,
          requiresPrescription: p.requiresPrescription ?? false,
          trackSerial: p.trackSerial ?? false,
          warrantyMonths: p.warrantyMonths ?? null,
        },
      });
      createdProducts.push(prod);

      for (const br of branchList) {
        await prisma.inventoryItem.create({
          data: {
            tenantId: tenant.id,
            branchId: br.id,
            productId: prod.id,
            quantity: p.qty,
            batchNumber: p.batchNumber ?? null,
            expiryDate,
          },
        });
        await prisma.stockMovement.create({
          data: {
            tenantId: tenant.id,
            branchId: br.id,
            productId: prod.id,
            userId: owner.id,
            type: StockMovementType.IN,
            quantityDelta: p.qty,
            balanceAfter: p.qty,
            referenceType: "OPENING_STOCK",
            notes: "Initial opening inventory",
          },
        });
      }
    }

    // Customers
    const createdCustomers = [];
    for (const c of config.customers) {
      const cust = await prisma.customer.create({
        data: {
          tenantId: tenant.id,
          name: c.name,
          email: c.email,
          phone: c.phone,
          customerType: c.type,
          creditLimit: c.creditLimit ?? 0,
          loyaltyPoints: 40,
        },
      });
      createdCustomers.push(cust);
    }

    // Suppliers + 1 Purchase Order
    const createdSuppliers = [];
    for (const sup of config.suppliers) {
      const s = await prisma.supplier.create({
        data: {
          tenantId: tenant.id,
          name: sup.name,
          contactPerson: sup.contact,
          email: sup.email,
          phone: sup.phone,
          paymentTerms: sup.terms,
        },
      });
      createdSuppliers.push(s);
    }

    if (createdSuppliers.length > 0 && createdProducts.length >= 2 && branchList.length > 0) {
      const firstBranch = branchList[0];
      const p1 = createdProducts[0];
      const p2 = createdProducts[1];
      const poTotal = Number(p1.costPrice) * 10 + Number(p2.costPrice) * 10;
      await prisma.purchaseOrder.create({
        data: {
          tenantId: tenant.id,
          branchId: firstBranch.id,
          supplierId: createdSuppliers[0].id,
          createdById: owner.id,
          poNumber: `PO-${firstBranch.code}-1001`,
          status: PurchaseOrderStatus.RECEIVED,
          totalAmount: poTotal,
          receivedAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
          notes: "Monthly replenishment stock",
          items: {
            create: [
              {
                productId: p1.id,
                quantity: 10,
                unitCost: p1.costPrice,
                lineTotal: Number(p1.costPrice) * 10,
              },
              {
                productId: p2.id,
                quantity: 10,
                unitCost: p2.costPrice,
                lineTotal: Number(p2.costPrice) * 10,
              },
            ],
          },
        },
      });
    }

    // 5+ Realistic Invoices across branches
    for (let i = 0; i < 5; i++) {
      const br = branchList[i % branchList.length];
      const prod = createdProducts[i % createdProducts.length];
      const cust = createdCustomers[i % createdCustomers.length];
      const qty = i + 1;
      const unitPrice = Number(prod.sellingPrice);
      const lineSub = unitPrice * qty;
      const taxRate = Number(prod.taxRate);
      const taxAmt = Number(((lineSub * taxRate) / 100).toFixed(2));
      const serviceCharge = prod.sectorCode === "RESTAURANT" ? 45 : 0;
      const grandTotal = Number((lineSub + taxAmt + serviceCharge).toFixed(2));
      const isPartial = i === 4;
      const paidAmt = isPartial ? Number((grandTotal * 0.5).toFixed(2)) : grandTotal;
      const balanceDue = Number((grandTotal - paidAmt).toFixed(2));
      const issuedAt = new Date(Date.now() - (5 - i) * 24 * 60 * 60 * 1000);

      const inv = await prisma.invoice.create({
        data: {
          tenantId: tenant.id,
          shopId: br.shopId,
          branchId: br.id,
          customerId: cust.id,
          createdById: owner.id,
          invoiceNumber: `${br.invoicePrefix}-${br.code}-${1001 + i}`,
          sectorCode: prod.sectorCode,
          status: isPartial ? InvoiceStatus.PARTIALLY_PAID : InvoiceStatus.PAID,
          subtotal: lineSub,
          discountTotal: 0,
          taxTotal: taxAmt,
          serviceCharge,
          grandTotal,
          amountPaid: paidAmt,
          balanceDue,
          orderType: prod.sectorCode === "RESTAURANT" ? "DINE_IN" : null,
          tableNumber: prod.sectorCode === "RESTAURANT" ? `T-${i + 1}` : null,
          kotStatus: prod.sectorCode === "RESTAURANT" ? "SERVED" : null,
          doctorName: prod.sectorCode === "PHARMACY" ? "Dr. A. Menon" : null,
          prescriptionRef: prod.sectorCode === "PHARMACY" ? `RX-88${i}` : null,
          issuedAt,
          items: {
            create: [
              {
                productId: prod.id,
                itemName: prod.name,
                sku: prod.sku,
                quantity: qty,
                unit: prod.unit,
                unitPrice,
                discountAmount: 0,
                taxRate,
                taxAmount: taxAmt,
                lineTotal: Number((lineSub + taxAmt).toFixed(2)),
                batchNumber: prod.batchNumber,
                expiryDate: prod.expiryDate,
                serialNumber: prod.trackSerial ? `SN-${config.slug.toUpperCase()}-${900 + i}` : null,
                warrantyMonths: prod.warrantyMonths,
              },
            ],
          },
        },
      });

      const methods: PaymentMethod[] = [
        PaymentMethod.UPI,
        PaymentMethod.CARD,
        PaymentMethod.CASH,
        PaymentMethod.BANK_TRANSFER,
        PaymentMethod.UPI,
      ];
      await prisma.payment.create({
        data: {
          tenantId: tenant.id,
          branchId: br.id,
          invoiceId: inv.id,
          recordedById: owner.id,
          amount: paidAmt,
          method: methods[i % methods.length],
          reference: `TXN-${config.slug.toUpperCase()}-${500 + i}`,
          paidAt: issuedAt,
        },
      });

      await prisma.usageEvent.upsert({
        where: { idempotencyKey: `invoice:${inv.id}` },
        update: {},
        create: {
          tenantId: tenant.id,
          resource: "invoices",
          quantity: 1,
          idempotencyKey: `invoice:${inv.id}`,
          metadataJson: { invoiceNumber: inv.invoiceNumber },
          createdAt: issuedAt,
        },
      });
    }

    await prisma.auditLog.create({
      data: {
        tenantId: tenant.id,
        actorId: superAdmin.id,
        actorEmail: superAdmin.email,
        actorRole: superAdmin.role,
        action: "CLIENT_ONBOARDED",
        entityType: "Tenant",
        entityId: tenant.id,
        summary: `Onboarded ${config.name} on ${config.planCode} plan (${config.primarySector})`,
      },
    });

    return tenant;
  }

  // 5. Seed 5 Diverse Multi-Sector Tenants
  await seedTenant({
    slug: "metromart-retail",
    name: "MetroMart Retail Group",
    legalName: "MetroMart Supermarkets Pvt Ltd",
    taxId: "29AABCM1234F1Z5",
    email: "ops@metromart.io",
    phone: "+91-9845011223",
    address: "80 Feet Road, Koramangala, Bengaluru",
    status: TenantStatus.ACTIVE,
    primarySector: "RETAIL",
    extraSectors: ["WHOLESALE"],
    planCode: "GROWTH",
    subStatus: SubscriptionStatus.ACTIVE,
    storageUsedMb: 340,
    ownerEmail: "owner@metromart.io",
    ownerName: "Vikram Rao",
    shops: [
      {
        code: "MM-SUP",
        name: "MetroMart Superstore",
        sectorCode: "RETAIL",
        invoicePrefix: "MMS",
        branches: [
          { code: "BLR-KRM", name: "Koramangala Flagship", city: "Bengaluru", isHeadOffice: true },
          { code: "BLR-IND", name: "Indiranagar Hub", city: "Bengaluru", isHeadOffice: false },
        ],
      },
      {
        code: "MM-WHL",
        name: "MetroMart B2B Depot",
        sectorCode: "WHOLESALE",
        invoicePrefix: "MMW",
        branches: [
          { code: "BLR-WFD", name: "Whitefield Wholesale", city: "Bengaluru", isHeadOffice: false },
        ],
      },
    ],
    employees: [
      { email: "manager@metromart.io", fullName: "Ananya Sharma", role: UserRole.BRANCH_MANAGER, branchCode: "BLR-KRM" },
      { email: "cashier@metromart.io", fullName: "Karthik Nair", role: UserRole.CASHIER, branchCode: "BLR-KRM" },
      { email: "inventory@metromart.io", fullName: "Deepak Verma", role: UserRole.INVENTORY_STAFF, branchCode: "BLR-IND" },
      { email: "accounts@metromart.io", fullName: "Meera Iyer", role: UserRole.ACCOUNTANT, branchCode: "BLR-WFD" },
    ],
    products: [
      { sku: "MM-RICE-5K", barcode: "8901001001", name: "Royal Basmati Rice 5kg", category: "Staples", unit: "BAG", sectorCode: "RETAIL", costPrice: 410, sellingPrice: 540, wholesalePrice: 485, minWholesaleQty: 10, taxRate: 5, qty: 80 },
      { sku: "MM-OIL-1L", barcode: "8901001002", name: "Cold Pressed Groundnut Oil 1L", category: "Oils", unit: "BTL", sectorCode: "RETAIL", costPrice: 180, sellingPrice: 235, wholesalePrice: 210, minWholesaleQty: 12, taxRate: 5, qty: 120 },
      { sku: "MM-COF-250", barcode: "8901001003", name: "Filter Coffee Roast 250g", category: "Beverages", unit: "PKT", sectorCode: "RETAIL", costPrice: 120, sellingPrice: 175, taxRate: 12, qty: 65 },
      { sku: "MM-DET-2K", barcode: "8901001004", name: "Ultra Clean Detergent 2kg", category: "Household", unit: "PKT", sectorCode: "RETAIL", costPrice: 195, sellingPrice: 280, taxRate: 18, qty: 45 },
      { sku: "MM-ALM-500", barcode: "8901001005", name: "California Almonds 500g", category: "Dry Fruits", unit: "PKT", sectorCode: "WHOLESALE", costPrice: 360, sellingPrice: 495, wholesalePrice: 430, minWholesaleQty: 15, taxRate: 12, qty: 55 },
      { sku: "MM-HON-500", barcode: "8901001006", name: "Wild Forest Honey 500g", category: "Organic", unit: "JAR", sectorCode: "RETAIL", costPrice: 210, sellingPrice: 320, taxRate: 5, qty: 9 },
    ],
    customers: [
      { name: "Priya Menon", email: "priya.m@example.com", phone: "+91-9900112201", type: CustomerType.VIP },
      { name: "Rohan Deshmukh", email: "rohan.d@example.com", phone: "+91-9900112202", type: CustomerType.RETAIL },
      { name: "FreshBite Catering", email: "orders@freshbite.example.com", phone: "+91-9900112203", type: CustomerType.B2B, creditLimit: 50000 },
      { name: "GreenLeaf Grocers", email: "buyer@greenleaf.example.com", phone: "+91-9900112204", type: CustomerType.B2B, creditLimit: 75000 },
      { name: "Siddharth Kulkarni", email: "sid.k@example.com", phone: "+91-9900112205", type: CustomerType.RETAIL },
    ],
    suppliers: [
      { name: "Deccan Agro Foods", contact: "Suresh Babu", email: "sales@deccanagro.example.com", phone: "+91-8041223301", terms: "Net 30" },
      { name: "Southern Spice & Oils", contact: "Lakshmi N", email: "supply@southernspice.example.com", phone: "+91-8041223302", terms: "Net 15" },
      { name: "PureHome FMCG Distributors", contact: "Arjun Patel", email: "arjun@purehome.example.com", phone: "+91-8041223303", terms: "Net 30" },
      { name: "Nilgiri Estates Co", contact: "Kavita R", email: "orders@nilgiri.example.com", phone: "+91-8041223304", terms: "COD" },
      { name: "Kaveri Grains Wholesale", contact: "Manoj Jain", email: "manoj@kaverigrains.example.com", phone: "+91-8041223305", terms: "Net 45" },
    ],
  });

  await seedTenant({
    slug: "medcare-pharmacy",
    name: "MedCare Pharmacy Chain",
    legalName: "MedCare Healthcare Pharmacies LLP",
    taxId: "27AAEFM5678G1Z9",
    email: "admin@medcare.io",
    phone: "+91-9820122334",
    address: "Linking Road, Bandra West, Mumbai",
    status: TenantStatus.ACTIVE,
    primarySector: "PHARMACY",
    planCode: "ENTERPRISE",
    subStatus: SubscriptionStatus.ACTIVE,
    storageUsedMb: 780,
    ownerEmail: "owner@medcare.io",
    ownerName: "Dr. Sneha Kulkarni",
    shops: [
      {
        code: "MC-PHM",
        name: "MedCare 24x7 Pharmacy",
        sectorCode: "PHARMACY",
        invoicePrefix: "MCP",
        branches: [
          { code: "MUM-BND", name: "Bandra West Flagship", city: "Mumbai", isHeadOffice: true },
          { code: "MUM-AND", name: "Andheri East Clinic", city: "Mumbai", isHeadOffice: false },
        ],
      },
    ],
    employees: [
      { email: "pharmacist@medcare.io", fullName: "Rakesh Joshi", role: UserRole.CASHIER, branchCode: "MUM-BND" },
      { email: "manager@medcare.io", fullName: "Pooja Hegde", role: UserRole.BRANCH_MANAGER, branchCode: "MUM-AND" },
    ],
    products: [
      { sku: "MED-PARA-650", name: "Dolo 650mg Strip (15s)", category: "Analgesics", unit: "STRIP", sectorCode: "PHARMACY", costPrice: 21, sellingPrice: 34, taxRate: 12, qty: 240, trackBatchExpiry: true, batchNumber: "DL-2604", expiryDaysFromNow: 360 },
      { sku: "MED-AMOX-500", name: "Amoxicillin 500mg Cap (10s)", category: "Antibiotics", unit: "STRIP", sectorCode: "PHARMACY", costPrice: 52, sellingPrice: 88, taxRate: 12, qty: 95, trackBatchExpiry: true, batchNumber: "AX-1102", expiryDaysFromNow: 180, requiresPrescription: true },
      { sku: "MED-AZIT-500", name: "Azithromycin 500mg Tab (5s)", category: "Antibiotics", unit: "STRIP", sectorCode: "PHARMACY", costPrice: 68, sellingPrice: 118, taxRate: 12, qty: 110, trackBatchExpiry: true, batchNumber: "AZ-889", expiryDaysFromNow: 24, requiresPrescription: true },
      { sku: "MED-VITD-60K", name: "Vitamin D3 60000 IU (4s)", category: "Supplements", unit: "STRIP", sectorCode: "PHARMACY", costPrice: 85, sellingPrice: 145, taxRate: 12, qty: 75, trackBatchExpiry: true, batchNumber: "VD-401", expiryDaysFromNow: 420 },
      { sku: "MED-OMEP-20", name: "Omeprazole 20mg Cap (15s)", category: "Gastro", unit: "STRIP", sectorCode: "PHARMACY", costPrice: 36, sellingPrice: 62, taxRate: 12, qty: 160, trackBatchExpiry: true, batchNumber: "OM-771", expiryDaysFromNow: 290 },
    ],
    customers: [
      { name: "Amitabh Sen", email: "amitabh@example.com", phone: "+91-9821001001", type: CustomerType.PATIENT },
      { name: "Neha Kapoor", email: "neha.k@example.com", phone: "+91-9821001002", type: CustomerType.PATIENT },
      { name: "City Care Clinic", email: "procure@citycare.example.com", phone: "+91-9821001003", type: CustomerType.B2B, creditLimit: 100000 },
      { name: "Rajeshwari Iyer", email: "rajeshwari@example.com", phone: "+91-9821001004", type: CustomerType.PATIENT },
      { name: "Farhan Merchant", email: "farhan@example.com", phone: "+91-9821001005", type: CustomerType.PATIENT },
    ],
    suppliers: [
      { name: "Cipla Med Depot", contact: "Nitin Shah", email: "mumbai@cipladepot.example.com", phone: "+91-2240112201", terms: "Net 30" },
      { name: "Sun Pharma Logistics", contact: "Divya Nair", email: "orders@sunpharma.example.com", phone: "+91-2240112202", terms: "Net 45" },
      { name: "Apollo MedSupply", contact: "Harish Mehta", email: "supply@apollomed.example.com", phone: "+91-2240112203", terms: "Net 15" },
      { name: "Wellness Surgicals", contact: "Gaurav Jain", email: "gaurav@wellness.example.com", phone: "+91-2240112204", terms: "Net 30" },
      { name: "Dr Reddys Channel", contact: "Sonia Das", email: "channel@drl.example.com", phone: "+91-2240112205", terms: "Net 30" },
    ],
  });

  await seedTenant({
    slug: "spicegarden-kitchens",
    name: "SpiceGarden Kitchens",
    legalName: "SpiceGarden Hospitality Pvt Ltd",
    taxId: "33AABCS9012H1Z3",
    email: "hello@spicegarden.io",
    phone: "+91-9840033445",
    address: "Cathedral Road, Gopalapuram, Chennai",
    status: TenantStatus.ACTIVE,
    primarySector: "RESTAURANT",
    planCode: "STARTER",
    subStatus: SubscriptionStatus.ACTIVE,
    storageUsedMb: 185,
    ownerEmail: "owner@spicegarden.io",
    ownerName: "Aravind Subramanian",
    shops: [
      {
        code: "SG-RST",
        name: "SpiceGarden Bistro",
        sectorCode: "RESTAURANT",
        invoicePrefix: "SGB",
        branches: [
          { code: "MAA-GOP", name: "Gopalapuram Main", city: "Chennai", isHeadOffice: true },
          { code: "MAA-ADY", name: "Adyar Express", city: "Chennai", isHeadOffice: false },
        ],
      },
    ],
    employees: [
      { email: "cashier@spicegarden.io", fullName: "Praveen Kumar", role: UserRole.CASHIER, branchCode: "MAA-GOP" },
    ],
    products: [
      { sku: "SG-BIRYANI", name: "Hyderabadi Dum Biryani", category: "Mains", unit: "PLATE", sectorCode: "RESTAURANT", costPrice: 120, sellingPrice: 320, taxRate: 5, qty: 999 },
      { sku: "SG-PANEER", name: "Paneer Butter Masala", category: "Mains", unit: "BOWL", sectorCode: "RESTAURANT", costPrice: 95, sellingPrice: 280, taxRate: 5, qty: 999 },
      { sku: "SG-NAAN", name: "Garlic Butter Naan", category: "Breads", unit: "PCS", sectorCode: "RESTAURANT", costPrice: 18, sellingPrice: 65, taxRate: 5, qty: 999 },
      { sku: "SG-CHAI", name: "Madras Filter Coffee", category: "Beverages", unit: "CUP", sectorCode: "RESTAURANT", costPrice: 15, sellingPrice: 55, taxRate: 5, qty: 999 },
      { sku: "SG-BROWNIE", name: "Sizzling Chocolate Brownie", category: "Desserts", unit: "PLATE", sectorCode: "RESTAURANT", costPrice: 65, sellingPrice: 195, taxRate: 5, qty: 999 },
      { sku: "SG-ROOM-STD", name: "Standard Lodge Room (AC)", category: "Lodge Rooms", unit: "NIGHT", sectorCode: "RESTAURANT", costPrice: 500, sellingPrice: 1600, taxRate: 12, qty: 999 },
      { sku: "SG-ROOM-DLX", name: "Deluxe Lodge Suite (AC + Breakfast)", category: "Lodge Rooms", unit: "NIGHT", sectorCode: "RESTAURANT", costPrice: 800, sellingPrice: 2800, taxRate: 12, qty: 999 },
    ],
    customers: [
      { name: "Table Walk-in Guest", email: "guest@spicegarden.io", phone: "+91-9000000001", type: CustomerType.RETAIL },
      { name: "Kavitha Raman", email: "kavitha@example.com", phone: "+91-9840100002", type: CustomerType.VIP },
      { name: "TechPark Corporate Lunch", email: "admin@techpark.example.com", phone: "+91-9840100003", type: CustomerType.B2B, creditLimit: 25000 },
      { name: "Vignesh Balaji", email: "vignesh@example.com", phone: "+91-9840100004", type: CustomerType.RETAIL },
      { name: "Shruti Venkat", email: "shruti@example.com", phone: "+91-9840100005", type: CustomerType.RETAIL },
    ],
    suppliers: [
      { name: "Koyambedu Fresh Produce", contact: "Murugan S", email: "murugan@koyambedu.example.com", phone: "+91-9840220001", terms: "Weekly" },
      { name: "Aavin Dairy Supply", contact: "Selvam P", email: "supply@aavin.example.com", phone: "+91-9840220002", terms: "COD" },
      { name: "Madras Spice Traders", contact: "Raghavan T", email: "raghavan@spicetraders.example.com", phone: "+91-9840220003", terms: "Net 15" },
      { name: "Heritage Bakery Inputs", contact: "Joseph A", email: "joseph@heritage.example.com", phone: "+91-9840220004", terms: "Net 15" },
      { name: "EcoPack Takeaway Boxes", contact: "Nandini K", email: "sales@ecopack.example.com", phone: "+91-9840220005", terms: "Net 30" },
    ],
  });

  await seedTenant({
    slug: "volttech-electronics",
    name: "VoltTech Electronics",
    legalName: "VoltTech Devices & Service Pvt Ltd",
    taxId: "07AABCV3456K1Z2",
    email: "support@volttech.io",
    phone: "+91-9811044556",
    address: "Nehru Place, New Delhi",
    status: TenantStatus.ACTIVE,
    primarySector: "ELECTRONICS",
    planCode: "GROWTH",
    subStatus: SubscriptionStatus.ACTIVE,
    storageUsedMb: 410,
    ownerEmail: "owner@volttech.io",
    ownerName: "Karan Malhotra",
    shops: [
      {
        code: "VT-ELC",
        name: "VoltTech Pro Store",
        sectorCode: "ELECTRONICS",
        invoicePrefix: "VTE",
        branches: [
          { code: "DEL-NP1", name: "Nehru Place Showroom", city: "New Delhi", isHeadOffice: true },
        ],
      },
    ],
    employees: [
      { email: "sales@volttech.io", fullName: "Ritu Arora", role: UserRole.CASHIER, branchCode: "DEL-NP1" },
    ],
    products: [
      { sku: "VT-LAP-PRO14", name: "ZenBook Pro 14 OLED", category: "Laptops", unit: "UNIT", sectorCode: "ELECTRONICS", costPrice: 74000, sellingPrice: 89990, taxRate: 18, qty: 18, trackSerial: true, warrantyMonths: 24 },
      { sku: "VT-MON-27", name: "UltraSharp 27 4K Monitor", category: "Monitors", unit: "UNIT", sectorCode: "ELECTRONICS", costPrice: 28000, sellingPrice: 36500, taxRate: 18, qty: 24, trackSerial: true, warrantyMonths: 36 },
      { sku: "VT-SSD-1TB", name: "NVMe Gen4 SSD 1TB", category: "Storage", unit: "PCS", sectorCode: "ELECTRONICS", costPrice: 5200, sellingPrice: 7490, taxRate: 18, qty: 40, trackSerial: true, warrantyMonths: 60 },
      { sku: "VT-HEAD-ANC", name: "Studio ANC Wireless Headset", category: "Audio", unit: "PCS", sectorCode: "ELECTRONICS", costPrice: 9500, sellingPrice: 14990, taxRate: 18, qty: 32, trackSerial: true, warrantyMonths: 12 },
      { sku: "VT-REPAIR-DIAG", name: "Laptop Motherboard Diagnostics", category: "Service", unit: "JOB", sectorCode: "ELECTRONICS", costPrice: 300, sellingPrice: 1200, taxRate: 18, qty: 999, warrantyMonths: 3 },
    ],
    customers: [
      { name: "Nikhil Bansal", email: "nikhil@example.com", phone: "+91-9811100001", type: CustomerType.RETAIL },
      { name: "PixelCraft Studios", email: "it@pixelcraft.example.com", phone: "+91-9811100002", type: CustomerType.B2B, creditLimit: 200000 },
      { name: "Aditi Khanna", email: "aditi@example.com", phone: "+91-9811100003", type: CustomerType.VIP },
      { name: "NorthStar Architecture", email: "ops@northstar.example.com", phone: "+91-9811100004", type: CustomerType.B2B, creditLimit: 150000 },
      { name: "Varun Saxena", email: "varun@example.com", phone: "+91-9811100005", type: CustomerType.RETAIL },
    ],
    suppliers: [
      { name: "Ingram Micro India", contact: "Tarun Gupta", email: "tarun@ingram.example.com", phone: "+91-1140010001", terms: "Net 30" },
      { name: "Redington Distribution", contact: "Simran Kaur", email: "simran@redington.example.com", phone: "+91-1140010002", terms: "Net 30" },
      { name: "Savex Tech Supplies", contact: "Amit Garg", email: "amit@savex.example.com", phone: "+91-1140010003", terms: "Net 15" },
      { name: "Compuage Infocom", contact: "Neeraj Roy", email: "neeraj@compuage.example.com", phone: "+91-1140010004", terms: "Net 30" },
      { name: "Rashi Peripherals", contact: "Pankaj Verma", email: "pankaj@rashi.example.com", phone: "+91-1140010005", terms: "Net 15" },
    ],
  });

  await seedTenant({
    slug: "apex-consulting",
    name: "Apex Consulting & Co",
    legalName: "Apex Advisory Services LLP",
    taxId: "36AABCA7890L1Z1",
    email: "billing@apexconsult.io",
    phone: "+91-9849055667",
    address: "HITEC City, Madhapur, Hyderabad",
    status: TenantStatus.TRIAL,
    primarySector: "SERVICES",
    planCode: "TRIAL",
    subStatus: SubscriptionStatus.TRIAL,
    storageUsedMb: 48,
    maxShops: 1,
    maxBranches: 1,
    maxEmployees: 3,
    ownerEmail: "owner@apexconsult.io",
    ownerName: "Meghna Reddy",
    shops: [
      {
        code: "AX-SRV",
        name: "Apex Advisory Practice",
        sectorCode: "SERVICES",
        invoicePrefix: "APX",
        branches: [
          { code: "HYD-HTC", name: "HITEC City Studio", city: "Hyderabad", isHeadOffice: true },
        ],
      },
    ],
    employees: [
      { email: "accounts@apexconsult.io", fullName: "Srinivas Rao", role: UserRole.ACCOUNTANT, branchCode: "HYD-HTC" },
    ],
    products: [
      { sku: "SRV-CLOUD-AUDIT", name: "Cloud Architecture Audit", category: "Advisory", unit: "ENG", sectorCode: "SERVICES", costPrice: 12000, sellingPrice: 45000, taxRate: 18, qty: 999 },
      { sku: "SRV-DEV-HR", name: "Senior Engineering Consulting", category: "Hourly", unit: "HOUR", sectorCode: "SERVICES", costPrice: 1800, sellingPrice: 3500, taxRate: 18, qty: 999 },
      { sku: "SRV-TAX-RET", name: "Monthly Compliance Retainer", category: "Retainer", unit: "MONTH", sectorCode: "SERVICES", costPrice: 5000, sellingPrice: 18000, taxRate: 18, qty: 999 },
      { sku: "SRV-UI-SPRINT", name: "Design System Sprint", category: "Design", unit: "SPRINT", sectorCode: "SERVICES", costPrice: 15000, sellingPrice: 55000, taxRate: 18, qty: 999 },
      { sku: "SRV-SEC-VAPT", name: "Security Penetration Review", category: "Security", unit: "ENG", sectorCode: "SERVICES", costPrice: 20000, sellingPrice: 65000, taxRate: 18, qty: 999 },
    ],
    customers: [
      { name: "FinEdge Payments Ltd", email: "ap@finedge.example.com", phone: "+91-9849100001", type: CustomerType.B2B, creditLimit: 300000 },
      { name: "CloudPulse AI", email: "finance@cloudpulse.example.com", phone: "+91-9849100002", type: CustomerType.B2B, creditLimit: 250000 },
      { name: "GreenGrid Energy", email: "billing@greengrid.example.com", phone: "+91-9849100003", type: CustomerType.B2B, creditLimit: 200000 },
      { name: "VitaHealth Diagnostics", email: "accounts@vitahealth.example.com", phone: "+91-9849100004", type: CustomerType.B2B, creditLimit: 150000 },
      { name: "UrbanMove Logistics", email: "payables@urbanmove.example.com", phone: "+91-9849100005", type: CustomerType.B2B, creditLimit: 180000 },
    ],
    suppliers: [
      { name: "AWS Cloud Credits Partner", contact: "Ramesh K", email: "billing@awsreseller.example.com", phone: "+91-4040010001", terms: "Net 30" },
      { name: "Workspace Hub Coworking", contact: "Swati M", email: "leases@wshub.example.com", phone: "+91-4040010002", terms: "Monthly" },
      { name: "LegalShield Partners", contact: "Vikramaditya P", email: "counsel@legalshield.example.com", phone: "+91-4040010003", terms: "Net 15" },
      { name: "Figma Enterprise Reseller", contact: "Anusha G", email: "licenses@designops.example.com", phone: "+91-4040010004", terms: "Annual" },
      { name: "CyberGuard Tools", contact: "Tarun B", email: "sales@cyberguard.example.com", phone: "+91-4040010005", terms: "Net 30" },
    ],
  });

  await seedTenant({
    slug: "kanchi-silks",
    name: "Kanchipuram Silks & Apparel",
    legalName: "Kanchi Handloom Textiles Pvt Ltd",
    taxId: "33AABCK5512R1Z8",
    email: "sales@kanchisilks.io",
    phone: "+91-9842200112",
    address: "Gandhi Road, Kanchipuram, Tamil Nadu",
    status: TenantStatus.ACTIVE,
    primarySector: "TEXTILE",
    planCode: "GROWTH",
    subStatus: SubscriptionStatus.ACTIVE,
    storageUsedMb: 220,
    ownerEmail: "owner@kanchisilks.io",
    ownerName: "Sundararajan K",
    shops: [
      {
        code: "KS-TXT",
        name: "Kanchi Silk Emporium",
        sectorCode: "TEXTILE",
        invoicePrefix: "KSE",
        branches: [
          { code: "KPM-MAIN", name: "Kanchipuram Flagship", city: "Kanchipuram", isHeadOffice: true },
          { code: "MAA-TNGR", name: "T. Nagar Showroom", city: "Chennai", isHeadOffice: false },
        ],
      },
    ],
    employees: [
      { email: "cashier@kanchisilks.io", fullName: "Lakshmi Priya", role: UserRole.CASHIER, branchCode: "KPM-MAIN" },
    ],
    products: [
      { sku: "TXT-SILK-RED-FS", name: "Kanchipuram Zari Silk Saree", category: "Sarees", unit: "PCS", sectorCode: "TEXTILE", costPrice: 6500, sellingPrice: 11500, taxRate: 5, qty: 35 },
      { sku: "TXT-KURTA-L-BLU", name: "Handloom Cotton Kurta (L / Indigo)", category: "Menswear", unit: "PCS", sectorCode: "TEXTILE", costPrice: 680, sellingPrice: 1299, taxRate: 12, qty: 60 },
      { sku: "TXT-SHIRT-M-WHT", name: "Pure Linen Formal Shirt (M / White)", category: "Menswear", unit: "PCS", sectorCode: "TEXTILE", costPrice: 920, sellingPrice: 1799, taxRate: 12, qty: 48 },
      { sku: "TXT-LEHN-S-GLD", name: "Bridal Banarasi Lehenga (S / Gold)", category: "Ethnic", unit: "SET", sectorCode: "TEXTILE", costPrice: 9500, sellingPrice: 16800, taxRate: 12, qty: 14 },
      { sku: "TXT-DHOTI-FS-CRM", name: "Pure Silk Veshti & Angavastram", category: "Traditional", unit: "SET", sectorCode: "TEXTILE", costPrice: 1400, sellingPrice: 2499, taxRate: 5, qty: 42 },
    ],
    customers: [
      { name: "Meenakshi Sundaram", email: "meenakshi@example.com", phone: "+91-9842211001", type: CustomerType.VIP },
      { name: "Kalyani Boutique", email: "orders@kalyani.example.com", phone: "+91-9842211002", type: CustomerType.B2B, creditLimit: 100000 },
      { name: "Arjun Natarajan", email: "arjun.n@example.com", phone: "+91-9842211003", type: CustomerType.RETAIL },
      { name: "Divya Bharathi", email: "divya.b@example.com", phone: "+91-9842211004", type: CustomerType.RETAIL },
      { name: "Sangeetha Silks Wholesale", email: "buy@sangeetha.example.com", phone: "+91-9842211005", type: CustomerType.B2B, creditLimit: 150000 },
    ],
    suppliers: [
      { name: "Kanchi Weaver Co-op", contact: "Murugesan V", email: "coop@kanchiweavers.example.com", phone: "+91-4427220001", terms: "Net 30" },
      { name: "Surat Zari & Fabrics", contact: "Mahesh Patel", email: "mahesh@suratzari.example.com", phone: "+91-2612000002", terms: "Net 30" },
      { name: "Coimbatore Cotton Mills", contact: "Senthil K", email: "sales@kovaimills.example.com", phone: "+91-4222000003", terms: "Net 15" },
      { name: "Banaras Loom Heritage", contact: "Rizwan Ali", email: "rizwan@banarasloom.example.com", phone: "+91-5422000004", terms: "Net 30" },
      { name: "Erode Dye & Prints", contact: "Velusamy R", email: "velu@erodedye.example.com", phone: "+91-4242000005", terms: "COD" },
    ],
  });

  // Backfill onboardingCompleted & sample expenses/custom roles for seeded tenants
  await prisma.tenant.updateMany({ data: { onboardingCompleted: true } });
  await prisma.tenantSubscription.updateMany({
    where: { plan: { allowOverage: true } },
    data: { approvedOverage: true },
  });
  for (const p of plansDef) {
    const planId = planMap[p.code]?.id;
    if (!planId) continue;
    await prisma.tenantSubscription.updateMany({
      where: { planId, billingCycle: BillingCycle.MONTHLY },
      data: { baseAmount: p.monthlyPrice },
    });
  }

  const mm = await prisma.tenant.findUnique({
    where: { slug: "metromart-retail" },
    include: { branches: true, users: true, shops: true },
  });
  if (mm && mm.branches[0]) {
    const existingExp = await prisma.expense.count({ where: { tenantId: mm.id } });
    if (existingExp === 0) {
      await prisma.expense.createMany({
        data: [
          { tenantId: mm.id, branchId: mm.branches[0].id, category: "Rent", title: "Flagship Store Monthly Rent", vendor: "Koramangala Estates", amount: 45000, paymentMethod: PaymentMethod.BANK_TRANSFER },
          { tenantId: mm.id, branchId: mm.branches[0].id, category: "Utilities", title: "BESCOM Electricity Bill", vendor: "BESCOM", amount: 8400, paymentMethod: PaymentMethod.UPI },
          { tenantId: mm.id, branchId: mm.branches[0].id, category: "Logistics", title: "Local Delivery Van Fuel", vendor: "IndianOil", amount: 4200, paymentMethod: PaymentMethod.CARD },
        ],
      });
    }
    const existingRole = await prisma.customRole.findFirst({ where: { tenantId: mm.id } });
    if (!existingRole) {
      await prisma.customRole.create({
        data: {
          tenantId: mm.id,
          name: "Floor Supervisor",
          description: "POS billing, inventory adjustments, and customer handling",
          permissions: ["billing:create", "billing:refund", "inventory:manage", "customers:manage"],
        },
      });
    }
  }

  // Ensure existing textile products have size/color attributes
  await prisma.product.updateMany({
    where: { sku: "TXT-KURTA-L-BLU", size: null },
    data: { size: "L", color: "Indigo Blue", variant: "Handloom Cotton" },
  });
  await prisma.product.updateMany({
    where: { sku: "TXT-SHIRT-M-WHT", size: null },
    data: { size: "M", color: "Ivory White", variant: "Pure Linen" },
  });
  await prisma.product.updateMany({
    where: { sku: "TXT-SILK-RED-FS", size: null },
    data: { size: "Free Size", color: "Crimson & Gold", variant: "Pure Mulberry Silk" },
  });

  // Backfill Restaurant + Lodge rooms & sample Room Stay folio for SpiceGarden Kitchens
  const sg = await prisma.tenant.findUnique({
    where: { slug: "spicegarden-kitchens" },
    include: { branches: true, shops: true, customers: true },
  });
  if (sg && sg.branches[0] && sg.shops[0]) {
    const lodgeRooms = [
      { sku: "SG-ROOM-STD", name: "Standard Lodge Room (AC)", category: "Lodge Rooms", unit: "NIGHT", costPrice: 500, sellingPrice: 1600, taxRate: 12 },
      { sku: "SG-ROOM-DLX", name: "Deluxe Lodge Suite (AC + Breakfast)", category: "Lodge Rooms", unit: "NIGHT", costPrice: 800, sellingPrice: 2800, taxRate: 12 },
    ];
    let dlxRoomProd = await prisma.product.findFirst({ where: { tenantId: sg.id, sku: "SG-ROOM-DLX" } });
    for (const rm of lodgeRooms) {
      const existingProd = await prisma.product.findFirst({ where: { tenantId: sg.id, sku: rm.sku } });
      if (!existingProd) {
        const created = await prisma.product.create({
          data: {
            tenantId: sg.id,
            sectorCode: "RESTAURANT",
            name: rm.name,
            sku: rm.sku,
            category: rm.category,
            unit: rm.unit,
            costPrice: rm.costPrice,
            sellingPrice: rm.sellingPrice,
            taxRate: rm.taxRate,
            lowStockThreshold: 1,
            isActive: true,
          },
        });
        if (rm.sku === "SG-ROOM-DLX") dlxRoomProd = created;
        for (const br of sg.branches) {
          await prisma.inventoryItem.create({
            data: { tenantId: sg.id, branchId: br.id, productId: created.id, quantity: 999 },
          });
        }
      }
    }
    const existingLodgeInv = await prisma.invoice.findFirst({
      where: { tenantId: sg.id, orderType: "ROOM_STAY" },
    });
    if (!existingLodgeInv && dlxRoomProd) {
      const roomQty = 2;
      const roomSub = Number(dlxRoomProd.sellingPrice) * roomQty;
      const roomTax = Number(((roomSub * Number(dlxRoomProd.taxRate)) / 100).toFixed(2));
      const roomService = 150;
      const grand = Number((roomSub + roomTax + roomService).toFixed(2));
      const checkIn = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000);
      const checkOut = new Date();
      const lodgeInv = await prisma.invoice.create({
        data: {
          tenantId: sg.id,
          shopId: sg.shops[0].id,
          branchId: sg.branches[0].id,
          customerId: sg.customers[1]?.id ?? sg.customers[0]?.id ?? null,
          invoiceNumber: `SGB-${sg.branches[0].code}-LDG204`,
          sectorCode: "RESTAURANT",
          status: InvoiceStatus.PAID,
          subtotal: roomSub,
          discountTotal: 0,
          taxTotal: roomTax,
          serviceCharge: roomService,
          grandTotal: grand,
          amountPaid: grand,
          balanceDue: 0,
          orderType: "ROOM_STAY",
          tableNumber: "R-204",
          sectorDataJson: {
            roomNumber: "R-204",
            guestName: sg.customers[1]?.name ?? "Kavitha Raman",
            guestIdProof: "DL-TN01-8842",
            checkInDate: checkIn.toISOString().slice(0, 10),
            checkOutDate: checkOut.toISOString().slice(0, 10),
            nights: 2,
            guestsCount: 2,
          },
          items: {
            create: [
              {
                productId: dlxRoomProd.id,
                itemName: dlxRoomProd.name,
                sku: dlxRoomProd.sku,
                quantity: roomQty,
                unit: dlxRoomProd.unit,
                unitPrice: dlxRoomProd.sellingPrice,
                taxRate: dlxRoomProd.taxRate,
                taxAmount: roomTax,
                lineTotal: Number((roomSub + roomTax).toFixed(2)),
              },
            ],
          },
        },
      });
      await prisma.payment.create({
        data: {
          tenantId: sg.id,
          branchId: sg.branches[0].id,
          invoiceId: lodgeInv.id,
          amount: grand,
          method: PaymentMethod.UPI,
          reference: "TXN-LDG-204",
        },
      });
      await prisma.usageEvent.upsert({
        where: { idempotencyKey: `invoice:${lodgeInv.id}` },
        update: {},
        create: {
          tenantId: sg.id,
          resource: "invoices",
          quantity: 1,
          idempotencyKey: `invoice:${lodgeInv.id}`,
          metadataJson: { invoiceNumber: lodgeInv.invoiceNumber, orderType: "ROOM_STAY" },
        },
      });
    }
  }

  console.log("Database seed completed successfully.");
}

main()
  .catch((e) => {
    console.error("Seed error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
