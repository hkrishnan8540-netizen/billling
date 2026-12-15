import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  getRequestClientMeta,
  hashPassword,
  requireApiAuth,
  verifyPassword,
} from "@/lib/auth";
import { resetPasswordSchema } from "@/lib/validation";
import { logAudit } from "@/lib/audit";

export async function POST(req: NextRequest) {
  const auth = await requireApiAuth();
  if (auth.error) return auth.error;

  const body = await req.json();
  const parsed = resetPasswordSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid password payload" },
      { status: 400 }
    );
  }

  const dbUser = await prisma.user.findUnique({ where: { id: auth.user.id } });
  if (!dbUser) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  if (!dbUser.mustResetPassword) {
    if (!parsed.data.currentPassword) {
      return NextResponse.json({ error: "Current password is required" }, { status: 400 });
    }
    const valid = await verifyPassword(parsed.data.currentPassword, dbUser.passwordHash);
    if (!valid) {
      return NextResponse.json({ error: "Current password is incorrect" }, { status: 400 });
    }
  }

  const passwordHash = await hashPassword(parsed.data.newPassword);
  await prisma.user.update({
    where: { id: dbUser.id },
    data: { passwordHash, mustResetPassword: false },
  });

  const meta = await getRequestClientMeta();
  await logAudit({
    tenantId: auth.user.tenantId,
    actorId: auth.user.id,
    actorEmail: auth.user.email,
    actorRole: auth.user.role,
    action: "PASSWORD_UPDATED",
    entityType: "User",
    entityId: auth.user.id,
    summary: `${auth.user.email} updated password`,
    ipAddress: meta.ipAddress,
  });

  return NextResponse.json({
    ok: true,
    redirectTo: auth.user.role === "SUPER_ADMIN" ? "/admin" : "/app",
  });
}
