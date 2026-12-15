import React, { Suspense } from "react";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { LoadingState } from "@/components/ui/DataState";

async function AdminGuard({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (user.mustResetPassword) redirect("/reset-password");
  if (user.role !== "SUPER_ADMIN") redirect("/app");
  return <DashboardShell user={user}>{children}</DashboardShell>;
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<LoadingState label="Verifying Super Admin session..." />}>
      <AdminGuard>{children}</AdminGuard>
    </Suspense>
  );
}
