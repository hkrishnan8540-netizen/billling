import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getRequestClientMeta, requireTenantApi } from "@/lib/auth";
import { customRoleSchema } from "@/lib/validation";
import { logAudit } from "@/lib/audit";

export async function GET() {
  const auth = await requireTenantApi("employees:manage");
  if (auth.error) return auth.error;

  const customRoles = await prisma.customRole.findMany({
    where: { tenantId: auth.tenantId },
    include: { _count: { select: { users: true } } },
    orderBy: { name: "asc" },
  });

  return NextResponse.json({ customRoles });
}

export async function POST(req: NextRequest) {
  const auth = await requireTenantApi("employees:manage", { write: true });
  if (auth.error) return auth.error;

  const body = await req.json();
  const parsed = customRoleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid custom role" }, { status: 400 });
  }

  const d = parsed.data;
  const dup = await prisma.customRole.findUnique({
    where: { tenantId_name: { tenantId: auth.tenantId, name: d.name } },
  });
  if (dup) {
    return NextResponse.json({ error: `Role "${d.name}" already exists` }, { status: 409 });
  }

  const role = await prisma.customRole.create({
    data: {
      tenantId: auth.tenantId,
      name: d.name,
      description: d.description ?? null,
      permissions: d.permissions,
    },
  });

  const meta = await getRequestClientMeta();
  await logAudit({
    tenantId: auth.tenantId,
    actorId: auth.user.id,
    actorEmail: auth.user.email,
    actorRole: auth.user.role,
    action: "CUSTOM_ROLE_CREATED",
    entityType: "CustomRole",
    entityId: role.id,
    summary: `Created custom role ${role.name}`,
    ipAddress: meta.ipAddress,
  });

  return NextResponse.json({ customRole: role }, { status: 201 });
}
