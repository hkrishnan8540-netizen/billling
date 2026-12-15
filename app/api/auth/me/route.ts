import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { getTenantUsageSummary } from "@/lib/subscription";

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  let usage = null;
  if (user.tenantId) {
    usage = await getTenantUsageSummary(user.tenantId);
  }

  return NextResponse.json({ user, usage });
}
