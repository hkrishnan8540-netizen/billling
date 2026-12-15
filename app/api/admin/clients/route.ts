import { NextRequest, NextResponse } from "next/server";
import { UserRole, TenantStatus, SubscriptionStatus, BillingRecordStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getRequestClientMeta, hashPassword, requireSuperAdminApi } from "@/lib/auth";
import { createClientSchema } from "@/lib/validation";
import { DEFAULT_ROLE_PERMISSIONS, slugify } from "@/lib/constants";
import { computeDurationPeriodEnd, getTenantUsageSummary, resolvePlanPriceForCycle } from "@/lib/subscription";
import { logAudit } from "@/lib/audit";

export async function GET(req: NextRequest) {
  const auth = await requireSuperAdminApi();
  if (auth.error) return auth.error;

  const { searchParams } = new URL(req.url);
  const search = searchParams.get("search")?.trim() ?? "";
  const status = searchParams.get("status")?.trim() ?? "";
  const sectorId = searchParams.get("sectorId")?.trim() ?? "";
  const page = Math.max(1, Number(searchParams.get("page") ?? 1));
  const pageSize = Math.min(50, Math.max(5, Number(searchParams.get("pageSize") ?? 12)));

  const where = {
    ...(status ? { status: status as TenantStatus } : {}),
    ...(sectorId ? { primarySectorId: sectorId } : {}),
    ...(search
      ? {
          OR: [
            { name: { contains: search, mode: "insensitive" as const } },
            { email: { contains: search, mode: "insensitive" as const } },
            { slug: { contains: search, mode: "insensitive" as const } },
          ],
        }
      : {}),
  };

  const [total, tenants] = await Promise.all([
    prisma.tenant.count({ where }),
    prisma.tenant.findMany({
      where,
      include: {
        primarySector: true,
        sectors: { include: { sector: true } },
        subscription: { include: { plan: true } },
        _count: { select: { shops: true, branches: true, users: true, invoices: true, products: true } },
      },
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);

  const enriched = await Promise.all(
    tenants.map(async (t) => {
      const usage = await getTenantUsageSummary(t.id);
      return { ...t, usage };
    })
  );

  return NextResponse.json({
    clients: enriched,
    pagination: { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) },
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireSuperAdminApi();
  if (auth.error) return auth.error;

  const body = await req.json();
  const parsed = createClientSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid client input" }, { status: 400 });
  }

  const data = parsed.data;
  const existingOwner = await prisma.user.findUnique({ where: { email: data.ownerEmail } });
  if (existingOwner) {
    return NextResponse.json({ error: "A user with this owner email already exists" }, { status: 409 });
  }

  const [primarySector, plan] = await Promise.all([
    prisma.businessSector.findUnique({ where: { id: data.primarySectorId } }),
    prisma.subscriptionPlan.findUnique({ where: { id: data.planId } }),
  ]);

  if (!primarySector || !primarySector.isActive) {
    return NextResponse.json({ error: "Selected primary sector is invalid or inactive" }, { status: 400 });
  }
  if (!plan || !plan.isActive) {
    return NextResponse.json({ error: "Selected subscription plan is invalid or inactive" }, { status: 400 });
  }

  const allSectorIds = Array.from(new Set([data.primarySectorId, ...(data.sectorIds ?? [])]));
  const sectors = await prisma.businessSector.findMany({ where: { id: { in: allSectorIds } } });

  let baseSlug = slugify(data.businessName) || "client";
  const slugConflict = await prisma.tenant.findUnique({ where: { slug: baseSlug } });
  if (slugConflict) {
    baseSlug = `${baseSlug}-${Date.now().toString(36).slice(-4)}`;
  }

  const passwordHash = await hashPassword(data.ownerPassword);
  const now = new Date();
  const effectiveDays = data.durationDays ?? plan.durationDays;
  const periodEnd = computeDurationPeriodEnd(now, data.billingCycle, effectiveDays);

  const baseAmount = resolvePlanPriceForCycle(plan, data.billingCycle, effectiveDays);
  const isTrial = plan.code === "TRIAL";

  const created = await prisma.$transaction(async (tx) => {
    const tenant = await tx.tenant.create({
      data: {
        name: data.businessName,
        slug: baseSlug,
        legalName: data.legalName ?? data.businessName,
        taxId: data.taxId ?? null,
        email: data.email,
        phone: data.phone ?? null,
        address: data.address ?? null,
        currency: data.currency,
        status: isTrial ? TenantStatus.TRIAL : TenantStatus.ACTIVE,
        maxShops: data.clientMaxShops ?? -1,
        maxBranches: data.clientMaxBranches ?? -1,
        maxEmployees: data.clientMaxEmployees ?? -1,
        primarySectorId: primarySector.id,
      },
    });

    for (const sec of sectors) {
      await tx.tenantSector.create({
        data: {
          tenantId: tenant.id,
          sectorId: sec.id,
          isPrimary: sec.id === primarySector.id,
          enabledModulesJson: Array.isArray(sec.modulesJson) ? sec.modulesJson : [],
        },
      });
    }

    const subscription = await tx.tenantSubscription.create({
      data: {
        tenantId: tenant.id,
        planId: plan.id,
        billingCycle: data.billingCycle,
        durationDays: data.durationDays ?? null,
        status: isTrial ? SubscriptionStatus.TRIAL : SubscriptionStatus.ACTIVE,
        currentPeriodStart: now,
        currentPeriodEnd: periodEnd,
        approvedOverage: plan.allowOverage,
        planSnapshotJson: {
          code: plan.code,
          name: plan.name,
          monthlyPrice: Number(plan.monthlyPrice),
          yearlyPrice: Number(plan.yearlyPrice),
          overageInvoicePrice: Number(plan.overageInvoicePrice),
        },
        baseAmount,
        overageAmount: 0,
      },
    });

    await tx.subscriptionBillingRecord.create({
      data: {
        tenantId: tenant.id,
        subscriptionId: subscription.id,
        periodStart: now,
        periodEnd,
        baseCharge: baseAmount,
        overageCharge: 0,
        totalAmount: baseAmount,
        status: BillingRecordStatus.PAID,
        paidAt: now,
        reference: `ONBOARD-${tenant.slug.toUpperCase()}`,
        usageSnapshotJson: { event: "Initial onboarding" },
      },
    });

    const owner = await tx.user.create({
      data: {
        email: data.ownerEmail,
        passwordHash,
        fullName: data.ownerName,
        phone: data.phone ?? null,
        role: UserRole.CLIENT_OWNER,
        tenantId: tenant.id,
        permissions: DEFAULT_ROLE_PERMISSIONS.CLIENT_OWNER,
        mustResetPassword: data.requirePasswordReset,
        isActive: true,
      },
    });

    const shopName = data.initialShopName?.trim() || `${data.businessName} Main`;
    const shop = await tx.shop.create({
      data: {
        tenantId: tenant.id,
        sectorId: primarySector.id,
        name: shopName,
        code: `${baseSlug.slice(0, 6).toUpperCase()}-01`,
        phone: data.phone ?? null,
        email: data.email,
        address: data.address ?? null,
        taxNumber: data.taxId ?? null,
        invoicePrefix: baseSlug.slice(0, 3).toUpperCase() || "INV",
      },
    });

    const branch = await tx.branch.create({
      data: {
        tenantId: tenant.id,
        shopId: shop.id,
        name: data.initialBranchName?.trim() || "Head Office Branch",
        code: `${baseSlug.slice(0, 6).toUpperCase()}-HQ`,
        phone: data.phone ?? null,
        address: data.address ?? null,
        isHeadOffice: true,
      },
    });

    return { tenant, owner, shop, branch, subscription };
  });

  const meta = await getRequestClientMeta();
  await logAudit({
    tenantId: created.tenant.id,
    actorId: auth.user.id,
    actorEmail: auth.user.email,
    actorRole: auth.user.role,
    action: "CLIENT_CREATED",
    entityType: "Tenant",
    entityId: created.tenant.id,
    summary: `Created client ${created.tenant.name} on ${plan.name} plan`,
    metadata: { ownerEmail: created.owner.email, primarySector: primarySector.code },
    ipAddress: meta.ipAddress,
  });

  return NextResponse.json({ client: created.tenant }, { status: 201 });
}
