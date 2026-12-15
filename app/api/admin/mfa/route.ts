import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getRequestClientMeta, requireSuperAdminApi } from "@/lib/auth";
import { buildOtpAuthUri, generateTotpSecret, verifyTotpCode } from "@/lib/security";
import { logAudit } from "@/lib/audit";

const mfaActionSchema = z.object({
  action: z.enum(["INIT", "ENABLE", "DISABLE"]),
  secret: z.string().optional(),
  totpCode: z.string().optional(),
});

export async function GET() {
  const auth = await requireSuperAdminApi();
  if (auth.error) return auth.error;

  const user = await prisma.user.findUnique({
    where: { id: auth.user.id },
    select: { mfaEnabled: true },
  });

  return NextResponse.json({ mfaEnabled: user?.mfaEnabled ?? false });
}

export async function POST(req: NextRequest) {
  const auth = await requireSuperAdminApi();
  if (auth.error) return auth.error;

  const body = await req.json();
  const parsed = mfaActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid MFA request" }, { status: 400 });
  }

  const meta = await getRequestClientMeta();
  const { action, secret, totpCode } = parsed.data;

  if (action === "INIT") {
    const newSecret = generateTotpSecret();
    const otpauthUri = buildOtpAuthUri(auth.user.email, newSecret);
    return NextResponse.json({ secret: newSecret, otpauthUri });
  }

  if (action === "ENABLE") {
    if (!secret || !totpCode || !verifyTotpCode(secret, totpCode)) {
      return NextResponse.json({ error: "Invalid 6-digit verification code" }, { status: 400 });
    }
    await prisma.user.update({
      where: { id: auth.user.id },
      data: { mfaEnabled: true, mfaSecret: secret },
    });
    await logAudit({
      actorId: auth.user.id,
      actorEmail: auth.user.email,
      actorRole: auth.user.role,
      action: "ADMIN_MFA_ENABLED",
      entityType: "User",
      entityId: auth.user.id,
      summary: `Super Admin enabled TOTP MFA`,
      ipAddress: meta.ipAddress,
    });
    return NextResponse.json({ mfaEnabled: true });
  }

  await prisma.user.update({
    where: { id: auth.user.id },
    data: { mfaEnabled: false, mfaSecret: null },
  });
  await logAudit({
    actorId: auth.user.id,
    actorEmail: auth.user.email,
    actorRole: auth.user.role,
    action: "ADMIN_MFA_DISABLED",
    entityType: "User",
    entityId: auth.user.id,
    summary: `Super Admin disabled TOTP MFA`,
    ipAddress: meta.ipAddress,
  });
  return NextResponse.json({ mfaEnabled: false });
}
