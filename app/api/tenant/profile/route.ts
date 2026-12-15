import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getRequestClientMeta, requireTenantApi } from "@/lib/auth";
import { logAudit } from "@/lib/audit";

const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(120),
  legalName: z.string().trim().max(150).optional().nullable(),
  taxId: z.string().trim().max(50).optional().nullable(),
  email: z.string().trim().email().toLowerCase(),
  phone: z.string().trim().max(30).optional().nullable(),
  address: z.string().trim().max(300).optional().nullable(),
  currency: z.string().trim().min(3).max(5).default("INR"),
  printingPreference: z.enum(["A4_STANDARD", "THERMAL_80MM"]).optional(),
  receiptFooter: z.string().trim().max(250).optional().nullable(),
  logoUrl: z.string().trim().max(300).optional().nullable(),
  onboardingCompleted: z.boolean().optional(),
});

export async function GET() {
  const auth = await requireTenantApi();
  if (auth.error) return auth.error;

  const tenant = await prisma.tenant.findUnique({
    where: { id: auth.tenantId },
    include: {
      primarySector: true,
      sectors: { include: { sector: true } },
    },
  });

  return NextResponse.json({ tenant });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireTenantApi("settings:manage", { write: true });
  if (auth.error) return auth.error;

  const body = await req.json();
  const parsed = updateProfileSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid profile input" }, { status: 400 });
  }

  const tenant = await prisma.tenant.update({
    where: { id: auth.tenantId },
    data: parsed.data,
  });

  const meta = await getRequestClientMeta();
  await logAudit({
    tenantId: auth.tenantId,
    actorId: auth.user.id,
    actorEmail: auth.user.email,
    actorRole: auth.user.role,
    action: "TENANT_PROFILE_UPDATED",
    entityType: "Tenant",
    entityId: auth.tenantId,
    summary: `Updated business profile (${tenant.name})`,
    ipAddress: meta.ipAddress,
  });

  return NextResponse.json({ tenant });
}
