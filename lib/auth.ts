import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify } from "jose";
import { cookies, headers } from "next/headers";
import { NextResponse } from "next/server";
import { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { DEFAULT_ROLE_PERMISSIONS, Permission } from "@/lib/constants";

export const SESSION_COOKIE_NAME = "nexbill_session";
const SESSION_DURATION_DAYS = 7;

function getJwtSecret(): Uint8Array {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 16) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("AUTH_SECRET environment variable must be configured with at least 16 characters.");
    }
    return new TextEncoder().encode("dev-only-fallback-secret-change-in-env-2026");
  }
  return new TextEncoder().encode(secret);
}

export function hashToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(password: string, passwordHash: string): Promise<boolean> {
  return bcrypt.compare(password, passwordHash);
}

export interface AssignedBranchInfo {
  branchId: string;
  branchName: string;
  branchCode: string;
  shopId: string;
  shopName: string;
  sectorCode: string;
  isPrimary: boolean;
}

export interface EnabledSectorInfo {
  sectorId: string;
  code: string;
  name: string;
  isPrimary: boolean;
  enabledModules: string[];
}

export interface SessionUser {
  id: string;
  sessionId: string;
  email: string;
  fullName: string;
  phone: string | null;
  role: UserRole;
  customRoleName: string | null;
  mustResetPassword: boolean;
  mfaEnabled: boolean;
  isImpersonating: boolean;
  impersonatedTenantId: string | null;
  tenantId: string | null;
  tenantName: string | null;
  tenantSlug: string | null;
  tenantStatus: string | null;
  onboardingCompleted: boolean;
  printingPreference: string;
  receiptFooter: string | null;
  currency: string;
  permissions: string[];
  assignedBranches: AssignedBranchInfo[];
  enabledSectors: EnabledSectorInfo[];
}

export async function createSessionForUser(
  userId: string,
  meta?: { ipAddress?: string | null; userAgent?: string | null }
) {
  const rawToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + SESSION_DURATION_DAYS * 24 * 60 * 60 * 1000);

  await prisma.session.create({
    data: {
      tokenHash,
      userId,
      expiresAt,
      ipAddress: meta?.ipAddress ?? null,
      userAgent: meta?.userAgent ?? null,
    },
  });

  const jwt = await new SignJWT({ sub: userId, jti: rawToken })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_DURATION_DAYS}d`)
    .sign(getJwtSecret());

  return { jwt, expiresAt, rawToken };
}

export async function attachSessionCookie(response: NextResponse, jwt: string, expiresAt: Date) {
  response.cookies.set(SESSION_COOKIE_NAME, jwt, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
}

export function clearSessionCookie(response: NextResponse) {
  response.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}

export async function getRequestClientMeta(): Promise<{ ipAddress: string | null; userAgent: string | null }> {
  try {
    const h = await headers();
    const forwardedFor = h.get("x-forwarded-for");
    const ipAddress = forwardedFor ? forwardedFor.split(",")[0].trim() : h.get("x-real-ip");
    const userAgent = h.get("user-agent");
    return { ipAddress: ipAddress ?? null, userAgent: userAgent ?? null };
  } catch {
    return { ipAddress: null, userAgent: null };
  }
}

export async function getSessionUser(): Promise<SessionUser | null> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    if (!token) return null;

    const verified = await jwtVerify(token, getJwtSecret());
    const rawToken = verified.payload.jti;
    if (typeof rawToken !== "string" || !rawToken) return null;

    const tokenHash = hashToken(rawToken);
    const session = await prisma.session.findUnique({
      where: { tokenHash },
      include: {
        user: {
          include: {
            customRole: true,
            tenant: {
              include: {
                sectors: {
                  include: { sector: true },
                  orderBy: { isPrimary: "desc" },
                },
              },
            },
            branchAccess: {
              include: {
                branch: true,
                shop: { include: { sector: true } },
              },
              orderBy: { isPrimary: "desc" },
            },
          },
        },
      },
    });

    if (!session || session.expiresAt < new Date()) {
      return null;
    }

    const user = session.user;
    if (!user.isActive) return null;

    const isImpersonating = user.role === "SUPER_ADMIN" && !!session.impersonatedTenantId;
    let activeTenant = user.tenant;
    if (isImpersonating && session.impersonatedTenantId) {
      activeTenant = await prisma.tenant.findUnique({
        where: { id: session.impersonatedTenantId },
        include: {
          sectors: {
            include: { sector: true },
            orderBy: { isPrimary: "desc" },
          },
        },
      });
    }

    const effectivePermissions =
      user.customRole?.permissions.length
        ? user.customRole.permissions
        : user.permissions.length > 0
          ? user.permissions
          : DEFAULT_ROLE_PERMISSIONS[user.role] ?? [];

    const assignedBranches: AssignedBranchInfo[] = user.branchAccess
      .filter((ba) => ba.branch.isActive && ba.shop.isActive)
      .map((ba) => ({
        branchId: ba.branchId,
        branchName: ba.branch.name,
        branchCode: ba.branch.code,
        shopId: ba.shopId,
        shopName: ba.shop.name,
        sectorCode: ba.shop.sector.code,
        isPrimary: ba.isPrimary,
      }));

    const enabledSectors: EnabledSectorInfo[] = (activeTenant?.sectors ?? []).map((ts) => {
      const mods = Array.isArray(ts.enabledModulesJson) ? (ts.enabledModulesJson as string[]) : [];
      return {
        sectorId: ts.sectorId,
        code: ts.sector.code,
        name: ts.sector.name,
        isPrimary: ts.isPrimary,
        enabledModules: mods,
      };
    });

    return {
      id: user.id,
      sessionId: session.id,
      email: user.email,
      fullName: user.fullName,
      phone: user.phone,
      role: user.role,
      customRoleName: user.customRole?.name ?? null,
      mustResetPassword: user.mustResetPassword,
      mfaEnabled: user.mfaEnabled,
      isImpersonating,
      impersonatedTenantId: isImpersonating ? (activeTenant?.id ?? null) : null,
      tenantId: activeTenant?.id ?? null,
      tenantName: activeTenant?.name ?? null,
      tenantSlug: activeTenant?.slug ?? null,
      tenantStatus: activeTenant?.status ?? null,
      onboardingCompleted: activeTenant?.onboardingCompleted ?? true,
      printingPreference: activeTenant?.printingPreference ?? "A4_STANDARD",
      receiptFooter: activeTenant?.receiptFooter ?? null,
      currency: activeTenant?.currency ?? "INR",
      permissions: effectivePermissions,
      assignedBranches,
      enabledSectors,
    };
  } catch {
    return null;
  }
}

export async function revokeCurrentSession(): Promise<void> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    if (!token) return;
    const verified = await jwtVerify(token, getJwtSecret());
    const rawToken = verified.payload.jti;
    if (typeof rawToken === "string" && rawToken) {
      await prisma.session.deleteMany({ where: { tokenHash: hashToken(rawToken) } });
    }
  } catch {
    // Ignore invalid token on logout
  }
}

export function hasPermission(user: SessionUser, permission: Permission): boolean {
  if (user.role === "SUPER_ADMIN" || user.role === "CLIENT_OWNER") return true;
  return user.permissions.includes(permission);
}

export function isTenantAccessible(user: SessionUser): boolean {
  if (user.role === "SUPER_ADMIN") return true;
  return user.tenantStatus !== "SUSPENDED" && user.tenantStatus !== "CANCELLED";
}

export function isTenantReadOnly(user: SessionUser): boolean {
  if (user.role === "SUPER_ADMIN") return false;
  return user.tenantStatus === "EXPIRED";
}

export function canAccessBranch(user: SessionUser, branchId: string): boolean {
  if (user.role === "SUPER_ADMIN" || user.role === "CLIENT_OWNER") return true;
  return user.assignedBranches.some((b) => b.branchId === branchId);
}

export function getAllowedBranchIds(user: SessionUser): string[] | null {
  if (user.role === "SUPER_ADMIN" || user.role === "CLIENT_OWNER") return null;
  return user.assignedBranches.map((b) => b.branchId);
}

export async function requireApiAuth(): Promise<
  { user: SessionUser; error?: never } | { user?: never; error: NextResponse }
> {
  const user = await getSessionUser();
  if (!user) {
    return { error: NextResponse.json({ error: "Authentication required" }, { status: 401 }) };
  }
  if (!isTenantAccessible(user)) {
    return {
      error: NextResponse.json(
        { error: `Workspace is ${user.tenantStatus?.toLowerCase() ?? "inactive"}. Contact platform administrator.` },
        { status: 403 }
      ),
    };
  }
  return { user };
}

export async function requireSuperAdminApi(): Promise<
  { user: SessionUser; error?: never } | { user?: never; error: NextResponse }
> {
  const auth = await requireApiAuth();
  if (auth.error) return auth;
  if (auth.user.role !== "SUPER_ADMIN") {
    return { error: NextResponse.json({ error: "Super Admin access required" }, { status: 403 }) };
  }
  return { user: auth.user };
}

export async function requireTenantApi(
  permission?: Permission,
  options?: { write?: boolean }
): Promise<{ user: SessionUser; tenantId: string; error?: never } | { user?: never; tenantId?: never; error: NextResponse }> {
  const auth = await requireApiAuth();
  if (auth.error) return auth;

  // Super Admin can access tenant endpoints ONLY when explicitly switched into support/impersonation mode
  if (auth.user.role === "SUPER_ADMIN" && !auth.user.isImpersonating) {
    return { error: NextResponse.json({ error: "Switch into a client workspace first" }, { status: 403 }) };
  }
  if (!auth.user.tenantId) {
    return { error: NextResponse.json({ error: "Tenant workspace account required" }, { status: 403 }) };
  }
  if (options?.write && isTenantReadOnly(auth.user)) {
    return {
      error: NextResponse.json(
        { error: "Subscription has expired. Workspace is in read-only mode until renewed.", code: "SUBSCRIPTION_EXPIRED" },
        { status: 403 }
      ),
    };
  }
  if (permission && !hasPermission(auth.user, permission)) {
    return { error: NextResponse.json({ error: `Missing permission: ${permission}` }, { status: 403 }) };
  }
  return { user: auth.user, tenantId: auth.user.tenantId };
}
