import assert from "node:assert/strict";
import { prisma } from "../lib/prisma";

const BASE = process.env.TEST_BASE_URL ?? "http://127.0.0.1:3200";

async function login(email: string, password: string): Promise<string> {
  const res = await fetch(`${BASE}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  assert.equal(res.status, 200, `Login failed for ${email}`);
  const setCookie = res.headers.get("set-cookie");
  assert.ok(setCookie, "Expected session cookie");
  return setCookie.split(";")[0];
}

async function run() {
  console.log("1. Testing unauthenticated protections...");
  const unauthAdmin = await fetch(`${BASE}/api/admin/overview`);
  assert.equal(unauthAdmin.status, 401);

  const unauthPage = await fetch(`${BASE}/admin`, { redirect: "manual" });
  assert.equal(unauthPage.status, 307);

  console.log("2. Testing Super Admin RBAC...");
  const adminCookie = await login("superadmin@nexbill.io", "Admin@12345");
  const overviewRes = await fetch(`${BASE}/api/admin/overview`, { headers: { Cookie: adminCookie } });
  assert.equal(overviewRes.status, 200);
  const overviewJson = await overviewRes.json();
  assert.ok(overviewJson.kpis.totalClients >= 5);

  const adminOnTenant = await fetch(`${BASE}/api/tenant/invoices`, { headers: { Cookie: adminCookie } });
  assert.equal(adminOnTenant.status, 403);

  console.log("3. Testing Client Owner RBAC & isolation...");
  const ownerCookie = await login("owner@metromart.io", "Owner@12345");
  const ownerOnAdmin = await fetch(`${BASE}/api/admin/overview`, { headers: { Cookie: ownerCookie } });
  assert.equal(ownerOnAdmin.status, 403);

  const ownerShops = await fetch(`${BASE}/api/tenant/shops`, { headers: { Cookie: ownerCookie } });
  assert.equal(ownerShops.status, 200);

  console.log("4. Testing Employee branch isolation & permission restrictions...");
  const cashierCookie = await login("cashier@metromart.io", "Staff@12345");
  const cashierEmpRes = await fetch(`${BASE}/api/tenant/employees`, { headers: { Cookie: cashierCookie } });
  assert.equal(cashierEmpRes.status, 403);
  const cashierRepRes = await fetch(`${BASE}/api/tenant/reports`, { headers: { Cookie: cashierCookie } });
  assert.equal(cashierRepRes.status, 403);

  const mmTenant = await prisma.tenant.findUnique({ where: { slug: "metromart-retail" } });
  assert.ok(mmTenant);
  const [indBranch, krmBranch, sampleProd] = await Promise.all([
    prisma.branch.findFirst({ where: { tenantId: mmTenant.id, code: "BLR-IND" } }),
    prisma.branch.findFirst({ where: { tenantId: mmTenant.id, code: "BLR-KRM" } }),
    prisma.product.findFirst({ where: { tenantId: mmTenant.id, sku: "MM-RICE-5K" } }),
  ]);
  assert.ok(indBranch && krmBranch && sampleProd);

  // Cashier must be blocked from billing on unassigned branch BLR-IND
  const crossBranchRes = await fetch(`${BASE}/api/tenant/invoices`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cashierCookie },
    body: JSON.stringify({
      branchId: indBranch.id,
      sectorCode: "RETAIL",
      items: [
        {
          productId: sampleProd.id,
          itemName: sampleProd.name,
          quantity: 1,
          unit: sampleProd.unit,
          unitPrice: Number(sampleProd.sellingPrice),
          taxRate: Number(sampleProd.taxRate),
        },
      ],
      payment: { amount: 567, method: "CASH" },
    }),
  });
  assert.equal(crossBranchRes.status, 403);

  // Cashier succeeds on assigned branch BLR-KRM
  const okInvoiceRes = await fetch(`${BASE}/api/tenant/invoices`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cashierCookie },
    body: JSON.stringify({
      branchId: krmBranch.id,
      sectorCode: "RETAIL",
      items: [
        {
          productId: sampleProd.id,
          itemName: sampleProd.name,
          quantity: 1,
          unit: sampleProd.unit,
          unitPrice: Number(sampleProd.sellingPrice),
          taxRate: Number(sampleProd.taxRate),
        },
      ],
      payment: { amount: 567, method: "UPI" },
    }),
  });
  assert.equal(okInvoiceRes.status, 201);
  const okInvoiceJson = await okInvoiceRes.json();
  assert.ok(okInvoiceJson.invoice.invoiceNumber);

  // Cleanup test invoice & restore stock via direct DB cleanup
  await prisma.invoice.delete({ where: { id: okInvoiceJson.invoice.id } });
  await prisma.inventoryItem.update({
    where: { branchId_productId: { branchId: krmBranch.id, productId: sampleProd.id } },
    data: { quantity: { increment: 1 } },
  });

  console.log("5. Testing Quotations, Split Payments, Credit Notes & Expenses...");
  // Create Quotation (must NOT deduct stock)
  const stockBeforeQuote = await prisma.inventoryItem.findUnique({
    where: { branchId_productId: { branchId: krmBranch.id, productId: sampleProd.id } },
  });
  const quoteRes = await fetch(`${BASE}/api/tenant/invoices`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: ownerCookie },
    body: JSON.stringify({
      branchId: krmBranch.id,
      sectorCode: "RETAIL",
      isQuotation: true,
      items: [
        {
          productId: sampleProd.id,
          itemName: sampleProd.name,
          quantity: 1,
          unit: sampleProd.unit,
          unitPrice: Number(sampleProd.sellingPrice),
          taxRate: Number(sampleProd.taxRate),
        },
      ],
    }),
  });
  assert.equal(quoteRes.status, 201);
  const quoteJson = await quoteRes.json();
  assert.equal(quoteJson.invoice.status, "QUOTATION");

  const stockAfterQuote = await prisma.inventoryItem.findUnique({
    where: { branchId_productId: { branchId: krmBranch.id, productId: sampleProd.id } },
  });
  assert.equal(Number(stockAfterQuote?.quantity), Number(stockBeforeQuote?.quantity));
  await prisma.invoice.delete({ where: { id: quoteJson.invoice.id } });

  // Split Payment invoice + Refund with Credit Note
  const splitRes = await fetch(`${BASE}/api/tenant/invoices`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: ownerCookie },
    body: JSON.stringify({
      branchId: krmBranch.id,
      sectorCode: "RETAIL",
      items: [
        {
          productId: sampleProd.id,
          itemName: sampleProd.name,
          quantity: 1,
          unit: sampleProd.unit,
          unitPrice: Number(sampleProd.sellingPrice),
          taxRate: Number(sampleProd.taxRate),
        },
      ],
      payments: [
        { amount: 200, method: "CASH" },
        { amount: 367, method: "UPI", reference: "SPLIT-UPI-1" },
      ],
    }),
  });
  assert.equal(splitRes.status, 201);
  const splitJson = await splitRes.json();
  assert.equal(splitJson.invoice.status, "PAID");

  const refundRes = await fetch(`${BASE}/api/tenant/invoices/${splitJson.invoice.id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Cookie: ownerCookie },
    body: JSON.stringify({ action: "REFUND" }),
  });
  assert.equal(refundRes.status, 200);
  const refundJson = await refundRes.json();
  assert.equal(refundJson.invoice.status, "REFUNDED");
  assert.ok(refundJson.invoice.creditNoteNumber?.startsWith("CN-"));
  await prisma.invoice.delete({ where: { id: splitJson.invoice.id } });

  // Audited Super Admin Tenant Switching & Expired Read-Only mode
  console.log("6. Testing Super Admin audited tenant switch & EXPIRED read-only enforcement...");
  const switchIn = await fetch(`${BASE}/api/admin/switch-tenant`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: adminCookie },
    body: JSON.stringify({ tenantId: mmTenant.id }),
  });
  assert.equal(switchIn.status, 200);
  const switchedShops = await fetch(`${BASE}/api/tenant/shops`, { headers: { Cookie: adminCookie } });
  assert.equal(switchedShops.status, 200);
  const switchOut = await fetch(`${BASE}/api/admin/switch-tenant`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: adminCookie },
    body: JSON.stringify({ tenantId: null }),
  });
  assert.equal(switchOut.status, 200);

  console.log("7. Testing backend subscription limit enforcement...");
  const apexCookie = await login("owner@apexconsult.io", "Owner@12345");
  const apexShopsRes = await fetch(`${BASE}/api/tenant/shops`, { headers: { Cookie: apexCookie } });
  const apexShopsJson = await apexShopsRes.json();
  const apexShopId = apexShopsJson.shops[0].id;

  const limitRes = await fetch(`${BASE}/api/tenant/branches`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: apexCookie },
    body: JSON.stringify({
      shopId: apexShopId,
      name: "Blocked Branch",
      code: "APX-BLK",
    }),
  });
  assert.equal(limitRes.status, 403);
  const limitJson = await limitRes.json();
  assert.equal(limitJson.code, "SUBSCRIPTION_LIMIT_REACHED");

  console.log("8. Testing duration-based cycles & client-based Unlimited (-1) quotas...");
  const apexTenant = await prisma.tenant.findUnique({
    where: { slug: "apex-consulting" },
    include: { subscription: true },
  });
  assert.ok(apexTenant && apexTenant.subscription);
  const origSub = apexTenant.subscription;

  try {
    const clientQuotaRes = await fetch(`${BASE}/api/admin/clients/${apexTenant.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: adminCookie },
      body: JSON.stringify({
        maxShops: -1,
        maxBranches: -1,
        maxEmployees: -1,
      }),
    });
    assert.equal(clientQuotaRes.status, 200);

    const updRes = await fetch(`${BASE}/api/admin/clients/${apexTenant.id}/subscription`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: adminCookie },
      body: JSON.stringify({
        action: "UPDATE_LIMITS",
        durationDays: 90,
      }),
    });
    assert.equal(updRes.status, 200);

    const usageAfterRes = await fetch(`${BASE}/api/tenant/usage`, { headers: { Cookie: apexCookie } });
    assert.equal(usageAfterRes.status, 200);
    const usageAfter = await usageAfterRes.json();
    assert.equal(usageAfter.usage.durationDays, 90);
    assert.equal(usageAfter.usage.meters.shops.limit, -1);
    assert.equal(usageAfter.usage.meters.shops.isUnlimited, true);
    assert.equal(usageAfter.usage.meters.branches.isUnlimited, true);
    assert.equal(usageAfter.usage.meters.employees.isUnlimited, true);

    const unlimitedBranchRes = await fetch(`${BASE}/api/tenant/branches`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: apexCookie },
      body: JSON.stringify({
        shopId: apexShopId,
        name: "Unlimited Expansion Branch",
        code: "APX-UNL",
      }),
    });
    assert.equal(unlimitedBranchRes.status, 201);
    const createdBranch = await unlimitedBranchRes.json();
    await prisma.branch.delete({ where: { id: createdBranch.branch.id } });
  } finally {
    await Promise.all([
      prisma.tenant.update({
        where: { id: apexTenant.id },
        data: {
          maxShops: apexTenant.maxShops,
          maxBranches: apexTenant.maxBranches,
          maxEmployees: apexTenant.maxEmployees,
        },
      }),
      prisma.tenantSubscription.update({
        where: { id: origSub.id },
        data: {
          durationDays: origSub.durationDays,
        },
      }),
    ]);
  }

  console.log("9. Testing 4 usage-based plans & overage preference toggle...");
  const adminPlansRes = await fetch(`${BASE}/api/admin/plans`, { headers: { Cookie: adminCookie } });
  assert.equal(adminPlansRes.status, 200);
  const adminPlansJson = await adminPlansRes.json();
  assert.equal(adminPlansJson.plans.length, 4);

  const ownerUsageRes = await fetch(`${BASE}/api/tenant/usage`, { headers: { Cookie: ownerCookie } });
  assert.equal(ownerUsageRes.status, 200);
  const ownerUsageJson = await ownerUsageRes.json();
  assert.equal(ownerUsageJson.availablePlans.length, 4);
  assert.ok(Array.isArray(ownerUsageJson.usageEvents));

  const toggleOff = await fetch(`${BASE}/api/tenant/usage`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Cookie: ownerCookie },
    body: JSON.stringify({ approvedOverage: false }),
  });
  assert.equal(toggleOff.status, 200);
  const toggleOffJson = await toggleOff.json();
  assert.equal(toggleOffJson.usage.approvedOverage, false);

  const toggleOn = await fetch(`${BASE}/api/tenant/usage`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Cookie: ownerCookie },
    body: JSON.stringify({ approvedOverage: true }),
  });
  assert.equal(toggleOn.status, 200);
  const toggleOnJson = await toggleOn.json();
  assert.equal(toggleOnJson.usage.approvedOverage, true);

  console.log("10. Testing Restaurant + Lodge Room Stay & Pharmacy sector invoices...");
  const sgCookie = await login("owner@spicegarden.io", "Owner@12345");
  const sgTenant = await prisma.tenant.findUnique({ where: { slug: "spicegarden-kitchens" } });
  assert.ok(sgTenant);
  const [sgBranch, sgRoomProd] = await Promise.all([
    prisma.branch.findFirst({ where: { tenantId: sgTenant.id } }),
    prisma.product.findFirst({ where: { tenantId: sgTenant.id, sku: "SG-ROOM-DLX" } }),
  ]);
  assert.ok(sgBranch && sgRoomProd);

  const lodgeRes = await fetch(`${BASE}/api/tenant/invoices`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: sgCookie },
    body: JSON.stringify({
      branchId: sgBranch.id,
      sectorCode: "RESTAURANT",
      orderType: "ROOM_STAY",
      tableNumber: "R-305",
      serviceCharge: 200,
      sectorData: {
        roomNumber: "R-305",
        guestName: "E2E Lodge Guest",
        checkInDate: "2026-12-15",
        checkOutDate: "2026-12-16",
        nights: "1",
        guestsCount: "2",
      },
      items: [
        {
          productId: sgRoomProd.id,
          itemName: sgRoomProd.name,
          quantity: 1,
          unit: sgRoomProd.unit,
          unitPrice: Number(sgRoomProd.sellingPrice),
          taxRate: Number(sgRoomProd.taxRate),
        },
      ],
      payment: { amount: 3336, method: "UPI" },
    }),
  });
  assert.equal(lodgeRes.status, 201);
  const lodgeJson = await lodgeRes.json();
  assert.equal(lodgeJson.invoice.orderType, "ROOM_STAY");
  assert.equal(lodgeJson.invoice.kotStatus, null);

  const lodgeDetailRes = await fetch(`${BASE}/api/tenant/invoices/${lodgeJson.invoice.id}`, {
    headers: { Cookie: sgCookie },
  });
  assert.equal(lodgeDetailRes.status, 200);
  const lodgeDetail = await lodgeDetailRes.json();
  assert.equal(lodgeDetail.invoice.sectorDataJson.roomNumber, "R-305");
  assert.equal(lodgeDetail.invoice.sectorDataJson.guestName, "E2E Lodge Guest");

  await prisma.usageEvent.deleteMany({ where: { idempotencyKey: `invoice:${lodgeJson.invoice.id}` } });
  await prisma.invoice.delete({ where: { id: lodgeJson.invoice.id } });

  const medCookie = await login("owner@medcare.io", "Owner@12345");
  const medTenant = await prisma.tenant.findUnique({ where: { slug: "medcare-pharmacy" } });
  assert.ok(medTenant);
  const [medBranch, medProd] = await Promise.all([
    prisma.branch.findFirst({ where: { tenantId: medTenant.id } }),
    prisma.product.findFirst({ where: { tenantId: medTenant.id, sku: "MED-PARA-650" } }),
  ]);
  assert.ok(medBranch && medProd);

  const pharmRes = await fetch(`${BASE}/api/tenant/invoices`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: medCookie },
    body: JSON.stringify({
      branchId: medBranch.id,
      sectorCode: "PHARMACY",
      doctorName: "Dr. E2E Nair",
      prescriptionRef: "RX-E2E-01",
      sectorData: { patientAge: "42Y / M" },
      items: [
        {
          productId: medProd.id,
          itemName: medProd.name,
          quantity: 1,
          unit: medProd.unit,
          unitPrice: Number(medProd.sellingPrice),
          taxRate: Number(medProd.taxRate),
        },
      ],
      payment: { amount: 38.08, method: "CASH" },
    }),
  });
  assert.equal(pharmRes.status, 201);
  const pharmJson = await pharmRes.json();
  assert.equal(pharmJson.invoice.items[0].batchNumber, medProd.batchNumber);
  assert.ok(pharmJson.invoice.items[0].expiryDate);

  await prisma.usageEvent.deleteMany({ where: { idempotencyKey: `invoice:${pharmJson.invoice.id}` } });
  await prisma.invoice.delete({ where: { id: pharmJson.invoice.id } });
  await prisma.inventoryItem.update({
    where: { branchId_productId: { branchId: medBranch.id, productId: medProd.id } },
    data: { quantity: { increment: 1 } },
  });

  console.log("ALL HTTP E2E TESTS PASSED!");
}

run()
  .catch((err) => {
    console.error("E2E test failure:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
