import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getRequestClientMeta, requireSuperAdminApi } from "@/lib/auth";
import { platformSettingsSchema } from "@/lib/validation";
import { logAudit } from "@/lib/audit";

export async function GET() {
  const auth = await requireSuperAdminApi();
  if (auth.error) return auth.error;

  const settings = await prisma.platformSetting.upsert({
    where: { id: "default" },
    update: {},
    create: { id: "default" },
  });

  return NextResponse.json({ settings });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireSuperAdminApi();
  if (auth.error) return auth.error;

  const body = await req.json();
  const parsed = platformSettingsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid settings" }, { status: 400 });
  }

  const settings = await prisma.platformSetting.upsert({
    where: { id: "default" },
    update: parsed.data,
    create: { id: "default", ...parsed.data },
  });

  const meta = await getRequestClientMeta();
  await logAudit({
    actorId: auth.user.id,
    actorEmail: auth.user.email,
    actorRole: auth.user.role,
    action: "PLATFORM_SETTINGS_UPDATED",
    entityType: "PlatformSetting",
    entityId: "default",
    summary: `Updated platform settings (${settings.platformName})`,
    metadata: parsed.data,
    ipAddress: meta.ipAddress,
  });

  return NextResponse.json({ settings });
}
