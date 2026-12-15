"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  Bell,
  Boxes,
  Building2,
  ChevronRight,
  Command,
  CreditCard,
  FileText,
  Gauge,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Plus,
  Receipt,
  Settings,
  ShieldCheck,
  Store,
  Truck,
  Users,
  UserCheck,
  Wallet,
  X,
} from "lucide-react";
import type { SessionUser } from "@/lib/auth";
import { ROLE_LABELS } from "@/lib/constants";
import { Badge, statusTone } from "@/components/ui/Badge";
import { CommandPalette, CommandEntry } from "@/components/layout/CommandPalette";

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  group: string;
}

interface AlertItem {
  id: string;
  title: string;
  detail: string;
  href: string;
  tone: "amber" | "rose" | "indigo";
}

interface SidebarUsageSnippet {
  planName: string;
  invoicesUsed: number;
  invoicesLimit: number;
  percentUsed: number;
  allowOverage: boolean;
}

export function DashboardShell({
  user,
  children,
}: {
  user: SessionUser;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [usageSnippet, setUsageSnippet] = useState<SidebarUsageSnippet | null>(null);

  const isSuperAdminConsole = user.role === "SUPER_ADMIN" && !user.isImpersonating;
  const isOwner = user.role === "CLIENT_OWNER" || user.isImpersonating;
  const hasPerm = (p: string) => isSuperAdminConsole || isOwner || user.permissions.includes(p);

  const navItems: NavItem[] = useMemo(() => {
    if (isSuperAdminConsole) {
      return [
        { label: "Platform Overview", href: "/admin", icon: LayoutDashboard, group: "Platform" },
        { label: "Clients & Tenants", href: "/admin/clients", icon: Building2, group: "Platform" },
        { label: "Subscription Plans", href: "/admin/plans", icon: CreditCard, group: "Catalog & Metering" },
        { label: "Business Sectors", href: "/admin/sectors", icon: Layers, group: "Catalog & Metering" },
        { label: "Audit Logs", href: "/admin/audit-logs", icon: FileText, group: "Governance" },
        { label: "Platform Settings", href: "/admin/settings", icon: Settings, group: "Governance" },
      ];
    }

    return [
      { label: "Workspace Home", href: "/app", icon: LayoutDashboard, group: "Core Billing" },
      ...(hasPerm("billing:create") || hasPerm("billing:refund")
        ? [{ label: "Billing & POS", href: "/app/billing", icon: Receipt, group: "Core Billing" }]
        : []),
      ...(hasPerm("customers:manage") || hasPerm("billing:create")
        ? [{ label: "Customers & Ledger", href: "/app/customers", icon: Users, group: "Core Billing" }]
        : []),
      ...(hasPerm("products:manage") || hasPerm("billing:create") || hasPerm("inventory:manage")
        ? [{ label: "Products & SKUs", href: "/app/products", icon: Package, group: "Catalog & Stock" }]
        : []),
      ...(hasPerm("inventory:manage") || hasPerm("products:manage")
        ? [{ label: "Inventory & Stock", href: "/app/inventory", icon: Boxes, group: "Catalog & Stock" }]
        : []),
      ...(hasPerm("suppliers:manage")
        ? [{ label: "Suppliers & PO", href: "/app/suppliers", icon: Truck, group: "Catalog & Stock" }]
        : []),
      ...(hasPerm("expenses:manage")
        ? [{ label: "Expenses", href: "/app/expenses", icon: Wallet, group: "Finance & Insights" }]
        : []),
      ...(hasPerm("reports:view")
        ? [{ label: "Reports & P&L", href: "/app/reports", icon: BarChart3, group: "Finance & Insights" }]
        : []),
      ...(hasPerm("shops:manage")
        ? [{ label: "Shops & Branches", href: "/app/shops", icon: Store, group: "Organization" }]
        : []),
      ...(hasPerm("employees:manage")
        ? [{ label: "Employees & Roles", href: "/app/employees", icon: UserCheck, group: "Organization" }]
        : []),
      ...(isOwner || hasPerm("settings:manage")
        ? [{ label: "Usage Plan & Settings", href: "/app/subscription", icon: Activity, group: "Organization" }]
        : []),
    ];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSuperAdminConsole, isOwner, user.permissions]);

  const groupedNav = useMemo(() => {
    const groups: Array<{ title: string; items: NavItem[] }> = [];
    for (const item of navItems) {
      let existing = groups.find((g) => g.title === item.group);
      if (!existing) {
        existing = { title: item.group, items: [] };
        groups.push(existing);
      }
      existing.items.push(item);
    }
    return groups;
  }, [navItems]);

  const activeNavLabel = useMemo(() => {
    const exact = navItems.find((n) => n.href === pathname);
    if (exact) return exact.label;
    const prefix = navItems.find((n) => n.href !== "/admin" && n.href !== "/app" && pathname.startsWith(n.href));
    return prefix?.label ?? (isSuperAdminConsole ? "Platform Administration" : "Workspace");
  }, [navItems, pathname, isSuperAdminConsole]);

  const commandItems: CommandEntry[] = useMemo(
    () =>
      navItems.map((n) => ({
        label: n.label,
        hint: `Navigate to ${n.href}`,
        href: n.href,
      })),
    [navItems]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    let active = true;
    const id = setTimeout(async () => {
      try {
        const res = await fetch("/api/alerts");
        if (res.ok && active) {
          const json = await res.json();
          setAlerts(json.alerts ?? []);
        }
      } catch {
        // Non-critical alerts badge
      }

      if (!isSuperAdminConsole) {
        try {
          const meRes = await fetch("/api/auth/me");
          if (meRes.ok && active) {
            const meJson = await meRes.json();
            if (meJson.usage) {
              setUsageSnippet({
                planName: meJson.usage.planName,
                invoicesUsed: meJson.usage.meters?.invoices?.used ?? 0,
                invoicesLimit: meJson.usage.meters?.invoices?.limit ?? 0,
                percentUsed: meJson.usage.meters?.invoices?.percentUsed ?? 0,
                allowOverage: Boolean(meJson.usage.allowOverage),
              });
            }
          }
        } catch {
          // Non-critical sidebar meter
        }
      }
    }, 0);
    return () => {
      active = false;
      clearTimeout(id);
    };
  }, [pathname, isSuperAdminConsole]);

  async function handleLogout() {
    setSigningOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.push("/login");
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  }

  async function exitImpersonation() {
    const res = await fetch("/api/admin/switch-tenant", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tenantId: null }),
    });
    const json = await res.json();
    if (res.ok) {
      router.push(json.redirectTo || "/admin");
      router.refresh();
    }
  }

  const initials = user.fullName
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const SidebarContent = (
    <div className="flex flex-col h-full bg-[#0b1120] text-slate-200 select-none">
      {/* Brand Bar */}
      <div className="px-4 h-16 border-b border-slate-800/80 flex items-center justify-between">
        <Link href={isSuperAdminConsole ? "/admin" : "/app"} className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 flex items-center justify-center text-white font-bold shadow-md shadow-blue-900/40 shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-sm font-bold tracking-tight text-white">NexBill</span>
              <span className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-blue-500/20 text-blue-300 border border-blue-500/30">
                PRO
              </span>
            </div>
            <div className="text-[11px] text-slate-400 truncate max-w-[140px]">
              {isSuperAdminConsole ? "Super Admin Console" : user.tenantName ?? "Client Workspace"}
            </div>
          </div>
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="lg:hidden text-slate-400 hover:text-white p-1"
          aria-label="Close sidebar"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Active Sector Strip */}
      {!isSuperAdminConsole && user.enabledSectors.length > 0 && (
        <div className="px-4 py-2.5 border-b border-slate-800/70 bg-slate-900/45 flex items-center justify-between gap-2">
          <span className="text-[10px] uppercase tracking-wider font-semibold text-slate-400">Sector</span>
          <div className="flex flex-wrap justify-end gap-1">
            {user.enabledSectors.map((sec) => (
              <span
                key={sec.sectorId}
                className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold bg-blue-500/15 text-blue-300 border border-blue-500/25"
              >
                {sec.code}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Navigation Groups */}
      <nav className="flex-1 px-3 py-4 space-y-5 overflow-y-auto" aria-label="Primary Navigation">
        {groupedNav.map((group) => (
          <div key={group.title}>
            <div className="px-3 mb-1.5 text-[10px] font-bold uppercase tracking-widest text-slate-500">
              {group.title}
            </div>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active =
                  item.href === "/admin" || item.href === "/app"
                    ? pathname === item.href
                    : pathname.startsWith(item.href);

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={`group flex items-center justify-between px-3 py-2 rounded-xl text-[13px] font-medium transition-all ${
                      active
                        ? "bg-blue-600 text-white shadow-sm shadow-blue-950/50"
                        : "text-slate-300 hover:text-white hover:bg-slate-800/70"
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon className={`w-4 h-4 shrink-0 ${active ? "text-white" : "text-slate-400 group-hover:text-slate-200"}`} />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {active && <ChevronRight className="w-3.5 h-3.5 opacity-80 shrink-0" />}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Usage Meter & User Footer */}
      <div className="p-3.5 border-t border-slate-800/80 bg-slate-900/40 space-y-2.5">
        {!isSuperAdminConsole && usageSnippet && (
          <Link
            href="/app/subscription"
            onClick={() => setMobileOpen(false)}
            className="block rounded-xl bg-slate-900/90 border border-slate-800 hover:border-blue-500/40 p-2.5 transition-colors"
          >
            <div className="flex items-center justify-between text-[11px] mb-1.5">
              <span className="flex items-center gap-1.5 font-semibold text-slate-200">
                <Gauge className="w-3.5 h-3.5 text-blue-400" />
                {usageSnippet.planName}
              </span>
              <span className="text-[10px] font-mono text-slate-400 tabular-nums">
                {usageSnippet.invoicesUsed}/
                {usageSnippet.invoicesLimit < 0 ? "∞" : usageSnippet.invoicesLimit}
              </span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${
                  usageSnippet.percentUsed >= 90
                    ? "bg-amber-400"
                    : "bg-blue-500"
                }`}
                style={{ width: `${Math.min(100, Math.max(4, usageSnippet.percentUsed))}%` }}
              />
            </div>
            <div className="mt-1 flex items-center justify-between text-[10px] text-slate-400">
              <span>Monthly invoice usage</span>
              <span className="text-blue-300 font-medium">
                {usageSnippet.allowOverage ? "Metered" : "Capped"}
              </span>
            </div>
          </Link>
        )}

        {!isSuperAdminConsole && user.assignedBranches.length > 0 && (
          <div className="px-2.5 py-2 rounded-xl bg-slate-900/70 border border-slate-800/80 text-xs">
            <div className="text-slate-400 text-[10px] uppercase tracking-wider font-semibold">Branch Scope</div>
            <div className="text-slate-200 font-medium mt-0.5 truncate">
              {user.assignedBranches.map((b) => b.branchName).join(", ")}
            </div>
          </div>
        )}

        <div className="flex items-center justify-between gap-2 pt-1">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-slate-800 border border-slate-700 flex items-center justify-center text-xs font-bold text-blue-300 shrink-0">
              {initials}
            </div>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-white truncate">{user.fullName}</div>
              <div className="text-[11px] text-slate-400 truncate">
                {user.customRoleName ?? ROLE_LABELS[user.role]}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            disabled={signingOut}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
            title="Sign out"
            aria-label="Sign out"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#f5f7fb]">
      <aside className="no-print hidden lg:block w-64 shrink-0 border-r border-slate-200/80">
        <div className="sticky top-0 h-screen">{SidebarContent}</div>
      </aside>

      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <div className="relative w-72 max-w-[85vw] h-full z-10">{SidebarContent}</div>
        </div>
      )}

      <div className="flex-1 flex flex-col min-w-0">
        {user.isImpersonating && (
          <div className="no-print bg-blue-950 text-blue-100 px-4 sm:px-6 py-2 text-xs flex items-center justify-between gap-3 border-b border-blue-900">
            <span className="font-medium">
              Audited Support Mode: Viewing workspace <strong>{user.tenantName}</strong> as Super Admin
            </span>
            <button
              type="button"
              onClick={exitImpersonation}
              className="inline-flex items-center gap-1 rounded-lg bg-white text-blue-950 px-2.5 py-1 font-semibold hover:bg-blue-50 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Return to Super Admin
            </button>
          </div>
        )}

        {!isSuperAdminConsole && user.tenantStatus === "EXPIRED" && (
          <div className="no-print bg-amber-50 border-b border-amber-200 text-amber-900 px-4 sm:px-6 py-2.5 text-xs flex items-center justify-between gap-3">
            <span className="flex items-center gap-2 font-medium">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              Subscription Expired — Workspace is in Read-Only Mode. Historical reports and receipts remain accessible.
            </span>
            <Link
              href="/app/subscription"
              className="rounded-lg bg-amber-600 text-white px-3 py-1 font-semibold hover:bg-amber-700 whitespace-nowrap"
            >
              Request Renewal
            </Link>
          </div>
        )}

        <header className="no-print sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200/90 px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="hidden sm:flex items-center gap-1.5 text-xs text-slate-400">
                <span className="font-medium text-slate-500 truncate max-w-[160px]">
                  {isSuperAdminConsole ? "NexBill Platform" : user.tenantName}
                </span>
                <span>/</span>
              </div>
              <span className="text-sm font-bold text-slate-900 truncate">{activeNavLabel}</span>
              {user.tenantStatus && <Badge tone={statusTone(user.tenantStatus)}>{user.tenantStatus}</Badge>}
            </div>
          </div>

          <div className="flex items-center gap-2.5 text-sm">
            {!isSuperAdminConsole && hasPerm("billing:create") && pathname !== "/app/billing" && (
              <Link
                href="/app/billing"
                className="hidden sm:inline-flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white px-3 py-1.5 text-xs font-semibold shadow-xs transition-colors"
              >
                <Plus className="w-3.5 h-3.5" /> New Invoice
              </Link>
            )}

            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              className="hidden md:inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/80 hover:bg-slate-100 px-3 py-1.5 text-xs text-slate-500 transition-colors"
            >
              <Command className="w-3.5 h-3.5" />
              <span>Quick Jump</span>
              <kbd className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-400">
                Ctrl+K
              </kbd>
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setAlertsOpen((v) => !v)}
                className="relative p-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 transition-colors"
                aria-label="Workspace alerts"
              >
                <Bell className="w-4 h-4" />
                {alerts.length > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center">
                    {alerts.length}
                  </span>
                )}
              </button>

              {alertsOpen && (
                <div className="absolute right-0 mt-2 w-80 rounded-2xl bg-white shadow-xl border border-slate-200 p-3 z-40">
                  <div className="text-xs font-bold text-slate-900 mb-2 flex items-center justify-between">
                    <span>Operational Alerts</span>
                    <button
                      type="button"
                      onClick={() => setAlertsOpen(false)}
                      className="text-slate-400 hover:text-slate-600"
                    >
                      ×
                    </button>
                  </div>
                  {alerts.length === 0 ? (
                    <div className="text-xs text-slate-500 py-4 text-center">
                      All systems nominal. No pending alerts.
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {alerts.map((a) => (
                        <Link
                          key={a.id}
                          href={a.href}
                          onClick={() => setAlertsOpen(false)}
                          className="block rounded-xl border border-slate-100 hover:bg-slate-50 p-2.5 text-xs transition-colors"
                        >
                          <div className="font-semibold text-slate-900">{a.title}</div>
                          <div className="text-slate-500 mt-0.5">{a.detail}</div>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="hidden sm:flex items-center gap-2 pl-2 border-l border-slate-200">
              <div className="text-right">
                <div className="font-semibold text-slate-800 text-xs leading-tight">{user.fullName}</div>
                <div className="text-[11px] text-slate-500 leading-tight">
                  {user.customRoleName ?? ROLE_LABELS[user.role]}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              disabled={signingOut}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-100 transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{signingOut ? "Signing out..." : "Sign out"}</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">{children}</main>
      </div>

      <CommandPalette open={cmdOpen} onClose={() => setCmdOpen(false)} items={commandItems} />
    </div>
  );
}
