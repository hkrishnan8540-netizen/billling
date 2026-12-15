import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { loginSchema } from "@/lib/validation";
import {
  attachSessionCookie,
  createSessionForUser,
  getRequestClientMeta,
  verifyPassword,
} from "@/lib/auth";
import { checkRateLimit, verifyTotpCode } from "@/lib/security";
import { logAudit } from "@/lib/audit";

export async function POST(req: NextRequest) {
  try {
    const meta = await getRequestClientMeta();
    const rateKey = `login:${meta.ipAddress ?? "local"}`;
    const rate = checkRateLimit(rateKey, 20, 60_000);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: `Too many login attempts. Retry in ${rate.retryAfterSec}s.` },
        { status: 429 }
      );
    }

    const body = await req.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid login input" },
        { status: 400 }
      );
    }

    const { email, password, totpCode } = parsed.data;

    const user = await prisma.user.findUnique({
      where: { email },
      include: { tenant: true },
    });

    if (!user || !(await verifyPassword(password, user.passwordHash))) {
      await logAudit({
        actorEmail: email,
        action: "LOGIN_FAILED",
        entityType: "Session",
        summary: `Failed login attempt for ${email}`,
        ipAddress: meta.ipAddress,
      });
      return NextResponse.json({ error: "Invalid email or password" }, { status: 401 });
    }

    if (!user.isActive) {
      return NextResponse.json(
        { error: "Your user account has been deactivated. Contact your administrator." },
        { status: 403 }
      );
    }

    if (user.tenant && (user.tenant.status === "SUSPENDED" || user.tenant.status === "CANCELLED")) {
      return NextResponse.json(
        {
          error: `Your organization (${user.tenant.name}) is currently ${user.tenant.status.toLowerCase()}. Please contact support.`,
        },
        { status: 403 }
      );
    }

    // Super Admin MFA Verification when enabled
    if (user.mfaEnabled && user.mfaSecret) {
      if (!totpCode) {
        return NextResponse.json({ requiresMfa: true, message: "Enter your 6-digit authenticator MFA code" });
      }
      if (!verifyTotpCode(user.mfaSecret, totpCode)) {
        await logAudit({
          actorId: user.id,
          actorEmail: user.email,
          actorRole: user.role,
          action: "LOGIN_MFA_FAILED",
          entityType: "Session",
          summary: `Invalid MFA code for ${user.email}`,
          ipAddress: meta.ipAddress,
        });
        return NextResponse.json({ error: "Invalid 6-digit MFA code", requiresMfa: true }, { status: 401 });
      }
    }

    const { jwt, expiresAt } = await createSessionForUser(user.id, meta);

    await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    await logAudit({
      tenantId: user.tenantId,
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.role,
      action: "LOGIN_SUCCESS",
      entityType: "Session",
      summary: `${user.email} signed in (${user.role})`,
      ipAddress: meta.ipAddress,
    });

    const redirectTo = user.mustResetPassword
      ? "/reset-password"
      : user.role === "SUPER_ADMIN"
        ? "/admin"
        : "/app";

    const response = NextResponse.json({
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
        tenantId: user.tenantId,
        tenantName: user.tenant?.name ?? null,
        mustResetPassword: user.mustResetPassword,
      },
      redirectTo,
    });

    await attachSessionCookie(response, jwt, expiresAt);
    return response;
  } catch (err) {
    console.error("Login error:", err);
    return NextResponse.json({ error: "Authentication service error" }, { status: 500 });
  }
}
