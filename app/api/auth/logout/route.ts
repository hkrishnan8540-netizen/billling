import { NextResponse } from "next/server";
import { clearSessionCookie, getRequestClientMeta, getSessionUser, revokeCurrentSession } from "@/lib/auth";
import { logAudit } from "@/lib/audit";

export async function POST() {
  try {
    const user = await getSessionUser();
    const meta = await getRequestClientMeta();
    await revokeCurrentSession();

    if (user) {
      await logAudit({
        tenantId: user.tenantId,
        actorId: user.id,
        actorEmail: user.email,
        actorRole: user.role,
        action: "LOGOUT",
        entityType: "Session",
        summary: `${user.email} signed out`,
        ipAddress: meta.ipAddress,
      });
    }

    const res = NextResponse.json({ ok: true });
    clearSessionCookie(res);
    return res;
  } catch (err) {
    console.error("Logout error:", err);
    const res = NextResponse.json({ ok: true });
    clearSessionCookie(res);
    return res;
  }
}
