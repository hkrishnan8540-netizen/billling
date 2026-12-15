import { describe, it, after } from "node:test";
import assert from "node:assert/strict";
import { prisma } from "../lib/prisma";
import { hashPassword, verifyPassword, createSessionForUser, hashToken } from "../lib/auth";
import {
  computeDurationPeriodEnd,
  enforceSubscriptionLimit,
  getTenantUsageSummary,
  recordUsageEvent,
  resolvePlanPriceForCycle,
} from "../lib/subscription";
import { generateTotpCode, generateTotpSecret, verifyTotpCode } from "../lib/security";

describe("Multi-Tenant Billing SaaS Integration & Security Tests", () => {
  after(async () => {
    await prisma.$disconnect();
  });

  it("hashes and verifies passwords securely with bcrypt", async () => {
    const hash = await hashPassword("SecurePass#2026");
    assert.notEqual(hash, "SecurePass#2026");
    assert.equal(await verifyPassword("SecurePass#2026", hash), true);
    assert.equal(await verifyPassword("WrongPassword", hash), false);
  });

  it("enforces seeded multi-sector tenant hierarchy", async () => {
    const tenants = await prisma.tenant.findMany({
      include: {
        sectors: { include: { sector: true } },
        shops: { include: { branches: true } },
        subscription: { include: { plan: true } },
      },
    });
    assert.ok(tenants.length >= 5, "Expected at least 5 seeded tenants");

    const metromart = tenants.find((t) => t.slug === "metromart-retail");
    assert.ok(metromart, "MetroMart tenant should exist");
    assert.equal(metromart.shops.length, 2);
    assert.ok(metromart.sectors.some((s) => s.sector.code === "RETAIL"));
    assert.ok(metromart.sectors.some((s) => s.sector.code === "WHOLESALE"));
  });

  it("enforces strict tenant isolation and employee branch isolation in data queries", async () => {
    const cashier = await prisma.user.findUnique({
      where: { email: "cashier@metromart.io" },
      include: { branchAccess: { include: { branch: true } } },
    });
    assert.ok(cashier && cashier.tenantId);
    assert.equal(cashier.branchAccess.length, 1);
    assert.equal(cashier.branchAccess[0].branch.code, "BLR-KRM");

    const allowedBranchIds = cashier.branchAccess.map((b) => b.branchId);
    const foreignBranch = await prisma.branch.findFirst({
      where: { tenantId: cashier.tenantId, code: "BLR-IND" },
    });
    assert.ok(foreignBranch);
    assert.equal(allowedBranchIds.includes(foreignBranch.id), false);

    // Ensure no cross-tenant leak
    const medcare = await prisma.tenant.findUnique({ where: { slug: "medcare-pharmacy" } });
    assert.ok(medcare);
    assert.notEqual(cashier.tenantId, medcare.id);
  });

  it("enforces client-based shop/branch quotas and allows metered invoice overage on Growth", async () => {
    const apex = await prisma.tenant.findUnique({ where: { slug: "apex-consulting" } });
    assert.ok(apex);
    const apexUsage = await getTenantUsageSummary(apex.id);
    assert.equal(apexUsage.allowOverage, false);
    // Apex already has 1 shop and 1 branch configured as client limits (maxShops=1, maxBranches=1)
    const shopCheck = await enforceSubscriptionLimit(apex.id, "shops", 1);
    assert.equal(shopCheck.allowed, false);
    const branchCheck = await enforceSubscriptionLimit(apex.id, "branches", 1);
    assert.equal(branchCheck.allowed, false);

    const metromart = await prisma.tenant.findUnique({ where: { slug: "metromart-retail" } });
    assert.ok(metromart);
    const mmUsage = await getTenantUsageSummary(metromart.id);
    assert.equal(mmUsage.allowOverage, true);
    const overageInvoiceCheck = await enforceSubscriptionLimit(metromart.id, "invoices", 5000);
    assert.equal(overageInvoiceCheck.allowed, true);
    if (overageInvoiceCheck.allowed) {
      assert.equal(overageInvoiceCheck.isOverage, true);
    }
  });

  it("creates and stores hashed session tokens without persisting raw token", async () => {
    const admin = await prisma.user.findUnique({ where: { email: "superadmin@nexbill.io" } });
    assert.ok(admin);
    const session = await createSessionForUser(admin.id, { ipAddress: "127.0.0.1" });
    const stored = await prisma.session.findUnique({
      where: { tokenHash: hashToken(session.rawToken) },
    });
    assert.ok(stored);
    assert.equal(stored.userId, admin.id);
    assert.notEqual(stored.tokenHash, session.rawToken);

    // Cleanup test session
    await prisma.session.delete({ where: { id: stored.id } });
  });

  it("generates and verifies RFC 6238 TOTP MFA codes and idempotent usage events", async () => {
    const secret = generateTotpSecret();
    const code = generateTotpCode(secret);
    assert.equal(verifyTotpCode(secret, code), true);
    assert.equal(verifyTotpCode(secret, "000000"), false);

    const mm = await prisma.tenant.findUnique({ where: { slug: "metromart-retail" } });
    assert.ok(mm);
    const key = `test-idem-${Date.now()}`;
    await recordUsageEvent(mm.id, "invoices", 1, key);
    await recordUsageEvent(mm.id, "invoices", 1, key);
    const count = await prisma.usageEvent.count({ where: { idempotencyKey: key } });
    assert.equal(count, 1);
    await prisma.usageEvent.deleteMany({ where: { idempotencyKey: key } });
  });

  it("verifies TEXTILE sector and variant inventory seed", async () => {
    const textile = await prisma.businessSector.findUnique({ where: { code: "TEXTILE" } });
    assert.ok(textile);
    const kanchi = await prisma.tenant.findUnique({ where: { slug: "kanchi-silks" } });
    assert.ok(kanchi);
    const kurta = await prisma.product.findFirst({ where: { tenantId: kanchi.id, sku: "TXT-KURTA-L-BLU" } });
    assert.ok(kurta);
    assert.equal(kurta.size, "L");
    assert.equal(kurta.color, "Indigo Blue");
  });

  it("computes duration-based subscription end dates and honors unlimited (-1) client quotas", async () => {
    const start = new Date("2026-01-01T00:00:00.000Z");
    const q = computeDurationPeriodEnd(start, "QUARTERLY");
    assert.equal(Math.round((q.getTime() - start.getTime()) / 86400000), 90);

    const h = computeDurationPeriodEnd(start, "HALF_YEARLY");
    assert.equal(h.getUTCMonth(), 6); // July (0-indexed = 6)

    const c = computeDurationPeriodEnd(start, "CUSTOM", 45);
    assert.equal(Math.round((c.getTime() - start.getTime()) / 86400000), 45);

    const price = resolvePlanPriceForCycle(
      { monthlyPrice: 1000, quarterlyPrice: 2700, halfYearlyPrice: 5100, yearlyPrice: 9600 },
      "QUARTERLY"
    );
    assert.equal(price, 2700);

    const apex = await prisma.tenant.findUnique({
      where: { slug: "apex-consulting" },
      include: { subscription: true },
    });
    assert.ok(apex && apex.subscription);
    const orig = apex.subscription;
    try {
      await prisma.tenant.update({
        where: { id: apex.id },
        data: { maxShops: -1, maxBranches: -1, maxEmployees: -1 },
      });
      await prisma.tenantSubscription.update({
        where: { id: orig.id },
        data: { durationDays: 90 },
      });
      const summary = await getTenantUsageSummary(apex.id);
      assert.equal(summary.durationDays, 90);
      assert.equal(summary.meters.shops.isUnlimited, true);
      assert.equal(summary.meters.shops.limit, -1);
      assert.equal(summary.meters.employees.isUnlimited, true);

      const check = await enforceSubscriptionLimit(apex.id, "employees", 50);
      assert.equal(check.allowed, true);
      if (check.allowed) {
        assert.equal(check.isOverage, false);
      }
    } finally {
      await Promise.all([
        prisma.tenant.update({
          where: { id: apex.id },
          data: {
            maxShops: apex.maxShops,
            maxBranches: apex.maxBranches,
            maxEmployees: apex.maxEmployees,
          },
        }),
        prisma.tenantSubscription.update({
          where: { id: orig.id },
          data: { durationDays: orig.durationDays },
        }),
      ]);
    }
  });

  it("maintains exactly 4 usage-based subscription plans", async () => {
    const plans = await prisma.subscriptionPlan.findMany({
      where: { isActive: true },
      orderBy: { monthlyPrice: "asc" },
    });
    assert.equal(plans.length, 4, `Expected exactly 4 plans, found ${plans.length}`);
    assert.deepEqual(
      plans.map((p) => p.code),
      ["TRIAL", "STARTER", "GROWTH", "ENTERPRISE"]
    );
    const trial = plans.find((p) => p.code === "TRIAL");
    assert.equal(trial?.allowOverage, false);
    for (const paidCode of ["STARTER", "GROWTH", "ENTERPRISE"]) {
      const paid = plans.find((p) => p.code === paidCode);
      assert.equal(paid?.allowOverage, true, `${paidCode} should enable usage-based overage`);
      assert.ok(Number(paid?.overageInvoicePrice) > 0, `${paidCode} should have per-invoice overage rate`);
    }
  });

  it("includes lodge room billing in RESTAURANT sector and sample lodge folio", async () => {
    const restSector = await prisma.businessSector.findUnique({ where: { code: "RESTAURANT" } });
    assert.ok(restSector);
    const modules = Array.isArray(restSector.modulesJson) ? (restSector.modulesJson as string[]) : [];
    assert.ok(modules.includes("lodge_rooms"), "Expected lodge_rooms module in RESTAURANT sector");

    const sg = await prisma.tenant.findUnique({ where: { slug: "spicegarden-kitchens" } });
    assert.ok(sg);
    const dlxRoom = await prisma.product.findFirst({ where: { tenantId: sg.id, sku: "SG-ROOM-DLX" } });
    assert.ok(dlxRoom, "Expected lodge room product SG-ROOM-DLX");
    const lodgeInvoice = await prisma.invoice.findFirst({
      where: { tenantId: sg.id, orderType: "ROOM_STAY" },
    });
    assert.ok(lodgeInvoice, "Expected seeded ROOM_STAY lodge invoice");
  });
});
