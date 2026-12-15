import React, { Suspense } from "react";
import { redirect } from "next/navigation";
import { getSessionUser, isTenantAccessible } from "@/lib/auth";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { LoadingState } from "@/components/ui/DataState";

async function TenantGuard({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (user.mustResetPassword) redirect("/reset-password");
  if (user.role === "SUPER_ADMIN" && !user.isImpersonating) redirect("/admin");
  if (!user.tenantId) redirect("/login");

  if (!isTenantAccessible(user)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-100 p-4">
        <div className="max-w-md w-full rounded-2xl bg-white border border-rose-200 p-8 text-center shadow-sm">
          <h1 className="text-xl font-bold text-slate-900">Workspace {user.tenantStatus}</h1>
          <p className="text-sm text-slate-600 mt-2">
            Your organization ({user.tenantName}) is currently {user.tenantStatus?.toLowerCase()}. Please contact your platform administrator to reactivate your subscription.
          </p>
          <form action="/api/auth/logout" method="POST" className="mt-6">
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-slate-900 text-white text-sm font-semibold"
            >
              Sign Out
            </button>
          </form>
        </div>
      </div>
    );
  }

  return <DashboardShell user={user}>{children}</DashboardShell>;
}

export default function AppWorkspaceLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<LoadingState label="Loading workspace..." />}>
      <TenantGuard>{children}</TenantGuard>
    </Suspense>
  );
}
