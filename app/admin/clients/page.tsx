"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowUpRight, Building2, ChevronLeft, ChevronRight, Copy, Plus, Search, Settings2 } from "lucide-react";
import { Badge, statusTone } from "@/components/ui/Badge";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState, ErrorBanner, LoadingState } from "@/components/ui/DataState";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/ToastProvider";
import { formatCurrency } from "@/lib/constants";

interface SectorOption {
  id: string;
  code: string;
  name: string;
  modules: string[];
}

type BillingCycleOption = "MONTHLY" | "QUARTERLY" | "HALF_YEARLY" | "YEARLY" | "CUSTOM";

interface PlanOption {
  id: string;
  code: string;
  name: string;
  monthlyPrice: string;
  quarterlyPrice?: string;
  halfYearlyPrice?: string;
  yearlyPrice: string;
  durationDays?: number;
}

interface ClientRow {
  id: string;
  name: string;
  slug: string;
  email: string;
  phone: string | null;
  status: string;
  maxShops: number;
  maxBranches: number;
  maxEmployees: number;
  primarySector: { id: string; code: string; name: string };
  sectors: Array<{ sectorId: string; isPrimary: boolean; enabledModulesJson: string[]; sector: { code: string; name: string } }>;
  subscription: {
    id: string;
    planId: string;
    billingCycle: BillingCycleOption;
    durationDays?: number | null;
    status: string;
    currentPeriodEnd: string;
    plan: { id: string; name: string; code: string };
    customMaxInvoices: number | null;
    customMaxProducts: number | null;
    allowOverageOverride: boolean | null;
  } | null;
  _count: { shops: number; branches: number; users: number; invoices: number; products: number };
  usage: {
    estimatedTotalAmount: number;
    estimatedOverageAmount: number;
    durationDays?: number;
    meters: Record<string, { label: string; used: number; limit: number; isUnlimited?: boolean; percentUsed: number; overageCharge: number }>;
  };
}

export default function AdminClientsPage() {
  const router = useRouter();
  const { notify } = useToast();
  const [clients, setClients] = useState<ClientRow[]>([]);
  const [sectors, setSectors] = useState<SectorOption[]>([]);
  const [plans, setPlans] = useState<PlanOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [sectorFilter, setSectorFilter] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [createOpen, setCreateOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [createForm, setCreateForm] = useState({
    businessName: "",
    email: "",
    phone: "",
    taxId: "",
    address: "",
    primarySectorId: "",
    extraSectorIds: [] as string[],
    planId: "",
    billingCycle: "MONTHLY" as BillingCycleOption,
    durationDays: "",
    clientMaxShops: "-1",
    clientMaxBranches: "-1",
    clientMaxEmployees: "-1",
    ownerName: "",
    ownerEmail: "",
    ownerPassword: "",
    requirePasswordReset: true,
    initialShopName: "",
    initialBranchName: "",
  });

  const [selectedClient, setSelectedClient] = useState<ClientRow | null>(null);
  const [managePlanId, setManagePlanId] = useState("");
  const [manageCycle, setManageCycle] = useState<BillingCycleOption>("MONTHLY");
  const [manageDurationDays, setManageDurationDays] = useState("");
  const [clientOrgLimits, setClientOrgLimits] = useState({
    maxShops: "-1",
    maxBranches: "-1",
    maxEmployees: "-1",
  });
  const [customLimits, setCustomLimits] = useState({
    customMaxInvoices: "",
    customMaxProducts: "",
  });
  const [assignedSectorIds, setAssignedSectorIds] = useState<string[]>([]);
  const [confirmSuspend, setConfirmSuspend] = useState<ClientRow | null>(null);
  const [upgradeRequests, setUpgradeRequests] = useState<
    Array<{
      id: string;
      billingCycle: string;
      approveOverage: boolean;
      notes: string | null;
      tenant: { name: string; currency: string };
      requestedPlan: { name: string; monthlyPrice: string };
    }>
  >([]);
  const [handoverCard, setHandoverCard] = useState<{
    businessName: string;
    ownerEmail: string;
    tempPassword: string;
    planName: string;
    sectorName: string;
  } | null>(null);

  const loadCatalogs = useCallback(async () => {
    const [secRes, planRes, upgRes] = await Promise.all([
      fetch("/api/admin/sectors"),
      fetch("/api/admin/plans"),
      fetch("/api/admin/upgrade-requests"),
    ]);
    const secJson = await secRes.json();
    const planJson = await planRes.json();
    if (upgRes.ok) {
      const upgJson = await upgRes.json();
      setUpgradeRequests(upgJson.requests ?? []);
    }
    if (secRes.ok) {
      setSectors(secJson.sectors);
      setCreateForm((prev) => ({
        ...prev,
        primarySectorId: prev.primarySectorId || secJson.sectors[0]?.id || "",
      }));
    }
    if (planRes.ok) {
      setPlans(planJson.plans);
      setCreateForm((prev) => ({
        ...prev,
        planId: prev.planId || planJson.plans[0]?.id || "",
      }));
    }
  }, []);

  const loadClients = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        pageSize: "10",
        ...(search ? { search } : {}),
        ...(statusFilter ? { status: statusFilter } : {}),
        ...(sectorFilter ? { sectorId: sectorFilter } : {}),
      });
      const res = await fetch(`/api/admin/clients?${qs}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Failed to load clients");
      setClients(json.clients);
      setTotalPages(json.pagination.totalPages);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load clients");
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter, sectorFilter]);

  useEffect(() => {
    const id = setTimeout(() => {
      void loadCatalogs();
    }, 0);
    return () => clearTimeout(id);
  }, [loadCatalogs]);

  useEffect(() => {
    const id = setTimeout(() => {
      void loadClients();
    }, 0);
    return () => clearTimeout(id);
  }, [loadClients]);

  async function handleCreateClient(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...createForm,
        durationDays: createForm.durationDays !== "" ? Number(createForm.durationDays) : undefined,
        clientMaxShops: createForm.clientMaxShops !== "" ? Number(createForm.clientMaxShops) : null,
        clientMaxBranches: createForm.clientMaxBranches !== "" ? Number(createForm.clientMaxBranches) : null,
        clientMaxEmployees: createForm.clientMaxEmployees !== "" ? Number(createForm.clientMaxEmployees) : null,
        sectorIds: [createForm.primarySectorId, ...createForm.extraSectorIds],
      };
      const res = await fetch("/api/admin/clients", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        notify(json.error ?? "Failed to create client", "error");
        return;
      }
      notify(`Onboarded ${json.client.name}`, "success");
      const secName = sectors.find((s) => s.id === createForm.primarySectorId)?.name ?? "Assigned Sector";
      const plName = plans.find((p) => p.id === createForm.planId)?.name ?? "Assigned Plan";
      setHandoverCard({
        businessName: createForm.businessName,
        ownerEmail: createForm.ownerEmail,
        tempPassword: createForm.ownerPassword,
        planName: plName,
        sectorName: secName,
      });
      setCreateOpen(false);
      loadClients();
    } finally {
      setSaving(false);
    }
  }

  function openManage(client: ClientRow) {
    setSelectedClient(client);
    setManagePlanId(client.subscription?.planId ?? plans[0]?.id ?? "");
    setManageCycle(client.subscription?.billingCycle ?? "MONTHLY");
    setManageDurationDays(
      client.subscription?.durationDays !== null && client.subscription?.durationDays !== undefined
        ? String(client.subscription.durationDays)
        : ""
    );
    setClientOrgLimits({
      maxShops: String(client.maxShops ?? -1),
      maxBranches: String(client.maxBranches ?? -1),
      maxEmployees: String(client.maxEmployees ?? -1),
    });
    setCustomLimits({
      customMaxInvoices:
        client.subscription?.customMaxInvoices !== null && client.subscription?.customMaxInvoices !== undefined
          ? String(client.subscription.customMaxInvoices)
          : "",
      customMaxProducts:
        client.subscription?.customMaxProducts !== null && client.subscription?.customMaxProducts !== undefined
          ? String(client.subscription.customMaxProducts)
          : "",
    });
    setAssignedSectorIds(client.sectors.map((s) => s.sectorId));
  }

  async function saveClientOrgLimits() {
    if (!selectedClient) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/clients/${selectedClient.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          maxShops: clientOrgLimits.maxShops !== "" ? Number(clientOrgLimits.maxShops) : -1,
          maxBranches: clientOrgLimits.maxBranches !== "" ? Number(clientOrgLimits.maxBranches) : -1,
          maxEmployees: clientOrgLimits.maxEmployees !== "" ? Number(clientOrgLimits.maxEmployees) : -1,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        notify(json.error ?? "Failed to update client organization quotas", "error");
        return;
      }
      notify("Updated client shop, branch & employee quotas", "success");
      setSelectedClient(null);
      loadClients();
    } finally {
      setSaving(false);
    }
  }

  async function switchIntoClient(clientId: string) {
    setSaving(true);
    try {
      const res = await fetch("/api/admin/switch-tenant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tenantId: clientId }),
      });
      const json = await res.json();
      if (!res.ok) {
        notify(json.error ?? "Unable to switch workspace", "error");
        return;
      }
      router.push(json.redirectTo || "/app");
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  async function resolveUpgradeRequest(requestId: string, decision: "APPROVE" | "REJECT") {
    setSaving(true);
    try {
      const res = await fetch("/api/admin/upgrade-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ requestId, decision }),
      });
      const json = await res.json();
      if (!res.ok) {
        notify(json.error ?? "Failed to resolve request", "error");
        return;
      }
      notify(`Upgrade request ${decision.toLowerCase()}d`, "success");
      loadCatalogs();
      loadClients();
    } finally {
      setSaving(false);
    }
  }

  async function runSubAction(
    clientId: string,
    action: "CHANGE_PLAN" | "RENEW" | "SUSPEND" | "ACTIVATE" | "EXPIRE" | "EXTEND" | "UPDATE_LIMITS" | "GENERATE_BILL"
  ) {
    setSaving(true);
    try {
      const payload: Record<string, unknown> = { action };
      if (action === "CHANGE_PLAN") {
        payload.planId = managePlanId;
        payload.billingCycle = manageCycle;
        if (manageDurationDays !== "") payload.durationDays = Number(manageDurationDays);
      } else if (action === "RENEW") {
        payload.billingCycle = manageCycle;
        if (manageDurationDays !== "") payload.durationDays = Number(manageDurationDays);
      } else if (action === "UPDATE_LIMITS") {
        if (manageDurationDays !== "") payload.durationDays = Number(manageDurationDays);
        payload.customMaxInvoices =
          customLimits.customMaxInvoices !== "" ? Number(customLimits.customMaxInvoices) : null;
        payload.customMaxProducts =
          customLimits.customMaxProducts !== "" ? Number(customLimits.customMaxProducts) : null;
      }

      const res = await fetch(`/api/admin/clients/${clientId}/subscription`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        notify(json.error ?? "Subscription action failed", "error");
        return;
      }
      notify(`Action ${action.replace(/_/g, " ")} completed`, "success");
      setConfirmSuspend(null);
      setSelectedClient(null);
      loadClients();
    } finally {
      setSaving(false);
    }
  }

  async function saveClientSectors() {
    if (!selectedClient) return;
    setSaving(true);
    try {
      const assignments = assignedSectorIds.map((sid) => {
        const sec = sectors.find((s) => s.id === sid);
        return {
          sectorId: sid,
          isPrimary: sid === selectedClient.primarySector.id,
          enabledModules: sec?.modules ?? [],
        };
      });
      const res = await fetch(`/api/admin/clients/${selectedClient.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sectorAssignments: assignments }),
      });
      const json = await res.json();
      if (!res.ok) {
        notify(json.error ?? "Failed to update sectors", "error");
        return;
      }
      notify("Updated client sector assignments", "success");
      setSelectedClient(null);
      loadClients();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Clients &amp; Subscriptions</h1>
          <p className="text-sm text-slate-500">
            Onboard businesses, assign industry sectors, configure plan quotas, and manage billing cycles.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2.5 text-sm font-semibold shadow-xs"
        >
          <Plus className="w-4 h-4" /> Onboard Client
        </button>
      </div>

      {upgradeRequests.length > 0 && (
        <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 space-y-2.5">
          <div className="text-xs font-bold uppercase tracking-wider text-amber-900">
            Pending Client Upgrade Requests ({upgradeRequests.length})
          </div>
          <div className="space-y-2">
            {upgradeRequests.map((req) => (
              <div
                key={req.id}
                className="rounded-xl bg-white border border-amber-200 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
              >
                <div>
                  <span className="font-bold text-slate-900">{req.tenant.name}</span> requested{" "}
                  <strong>{req.requestedPlan.name}</strong> ({req.billingCycle})
                  {req.approveOverage && " • Overage Approved"}
                  {req.notes && <div className="text-slate-500 mt-0.5">Note: {req.notes}</div>}
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => resolveUpgradeRequest(req.id, "APPROVE")}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold hover:bg-emerald-700"
                  >
                    Approve &amp; Apply
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => resolveUpgradeRequest(req.id, "REJECT")}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 font-semibold"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="rounded-2xl bg-white border border-slate-200 p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search client name, email, or slug..."
            className="w-full rounded-xl border border-slate-200 pl-9 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
        >
          <option value="">All Statuses</option>
          <option value="ACTIVE">Active</option>
          <option value="TRIAL">Trial</option>
          <option value="EXPIRED">Expired (Read-Only)</option>
          <option value="SUSPENDED">Suspended</option>
          <option value="CANCELLED">Cancelled</option>
        </select>
        <select
          value={sectorFilter}
          onChange={(e) => {
            setSectorFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
        >
          <option value="">All Sectors</option>
          {sectors.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <LoadingState label="Loading client organizations..." />
      ) : error ? (
        <ErrorBanner message={error} onRetry={loadClients} />
      ) : clients.length === 0 ? (
        <EmptyState
          title="No clients found"
          description="No client organizations match your current filters."
        />
      ) : (
        <div className="rounded-2xl bg-white border border-slate-200 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-5 py-3 font-semibold">Organization</th>
                  <th className="px-5 py-3 font-semibold">Sectors</th>
                  <th className="px-5 py-3 font-semibold">Plan</th>
                  <th className="px-5 py-3 font-semibold">Status</th>
                  <th className="px-5 py-3 font-semibold">Usage</th>
                  <th className="px-5 py-3 font-semibold">Est. Bill</th>
                  <th className="px-5 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {clients.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5">
                      <div className="font-semibold text-slate-900 flex items-center gap-2">
                        <Building2 className="w-4 h-4 text-slate-400" />
                        {c.name}
                      </div>
                      <div className="text-xs text-slate-500">{c.email}</div>
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex flex-wrap gap-1">
                        {c.sectors.map((s) => (
                          <span
                            key={s.sectorId}
                            className="text-[11px] font-medium px-2 py-0.5 rounded bg-indigo-50 text-indigo-700"
                          >
                            {s.sector.code}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="font-medium text-slate-800">{c.subscription?.plan.name ?? "-"}</div>
                      <div className="text-xs text-slate-500">
                        {c.subscription?.billingCycle}
                        {c.subscription?.durationDays ? ` (${c.subscription.durationDays}d)` : ""}
                      </div>
                    </td>
                    <td className="px-5 py-3.5">
                      <Badge tone={statusTone(c.status)}>{c.status}</Badge>
                    </td>
                    <td className="px-5 py-3.5 text-xs text-slate-600">
                      <div>
                        Shops {c.usage.meters.shops.used}/
                        {c.usage.meters.shops.limit < 0 ? "∞" : c.usage.meters.shops.limit} • Staff{" "}
                        {c.usage.meters.employees?.used ?? c._count.users}/
                        {(c.usage.meters.employees?.limit ?? 0) < 0 ? "∞" : c.usage.meters.employees?.limit}
                      </div>
                      <div>
                        Invoices {c.usage.meters.invoices.used}/
                        {c.usage.meters.invoices.limit < 0 ? "∞" : c.usage.meters.invoices.limit} • Products{" "}
                        {c.usage.meters.products.used}/
                        {c.usage.meters.products.limit < 0 ? "∞" : c.usage.meters.products.limit}
                      </div>
                    </td>
                    <td className="px-5 py-3.5 font-semibold text-slate-900">
                      {formatCurrency(c.usage.estimatedTotalAmount)}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openManage(c)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                        >
                          <Settings2 className="w-3.5 h-3.5" /> Manage
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="px-5 py-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500">
            <span>
              Page {page} of {totalPages}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="p-1.5 rounded-lg border border-slate-200 disabled:opacity-40"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="p-1.5 rounded-lg border border-slate-200 disabled:opacity-40"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Onboard Client Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Onboard New Client Organization"
        subtitle="Creates tenant workspace, owner credentials, subscription, primary shop & head office branch."
        maxWidth="2xl"
      >
        <form onSubmit={handleCreateClient} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Business Name</label>
              <input
                required
                value={createForm.businessName}
                onChange={(e) => setCreateForm({ ...createForm, businessName: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Business Email</label>
              <input
                type="email"
                required
                value={createForm.email}
                onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Phone</label>
              <input
                value={createForm.phone}
                onChange={(e) => setCreateForm({ ...createForm, phone: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Tax ID / GSTIN</label>
              <input
                value={createForm.taxId}
                onChange={(e) => setCreateForm({ ...createForm, taxId: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Primary Sector</label>
              <select
                value={createForm.primarySectorId}
                onChange={(e) => setCreateForm({ ...createForm, primarySectorId: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                {sectors.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Subscription Plan</label>
              <select
                value={createForm.planId}
                onChange={(e) => setCreateForm({ ...createForm, planId: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                {plans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({formatCurrency(p.monthlyPrice)}/mo)
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Subscription Duration</label>
              <select
                value={createForm.billingCycle}
                onChange={(e) => setCreateForm({ ...createForm, billingCycle: e.target.value as BillingCycleOption })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="MONTHLY">Monthly (30 Days)</option>
                <option value="QUARTERLY">Quarterly (90 Days)</option>
                <option value="HALF_YEARLY">Half-Yearly (180 Days)</option>
                <option value="YEARLY">Yearly (365 Days)</option>
                <option value="CUSTOM">Custom Duration</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Duration Days (Optional)</label>
              <input
                type="number"
                min={1}
                placeholder="Auto from cycle"
                value={createForm.durationDays}
                onChange={(e) => setCreateForm({ ...createForm, durationDays: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="border-t border-slate-200 pt-3">
            <div className="text-xs font-semibold text-slate-700 mb-2">
              Client-Based Shop, Branch &amp; Employee Capacity (Independent of Subscription)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              {[
                { key: "clientMaxShops", label: "Allowed Shops" },
                { key: "clientMaxBranches", label: "Allowed Branches" },
                { key: "clientMaxEmployees", label: "Allowed Employees" },
              ].map((q) => {
                const val = createForm[q.key as keyof typeof createForm] as string;
                const isUnl = val === "-1" || val === "";
                return (
                  <div key={q.key} className="rounded-xl border border-slate-200 p-2.5 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-slate-700">{q.label}</span>
                      <label className="inline-flex items-center gap-1 text-[11px] text-indigo-700 font-semibold">
                        <input
                          type="checkbox"
                          checked={isUnl}
                          onChange={(e) =>
                            setCreateForm({
                              ...createForm,
                              [q.key]: e.target.checked ? "-1" : "5",
                            })
                          }
                        />
                        Unlimited
                      </label>
                    </div>
                    <input
                      type="number"
                      min={1}
                      disabled={isUnl}
                      placeholder={isUnl ? "Unlimited (-1)" : "Enter max count"}
                      value={isUnl ? "" : val}
                      onChange={(e) => setCreateForm({ ...createForm, [q.key]: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs disabled:bg-slate-100"
                    />
                  </div>
                );
              })}
            </div>
          </div>

          <div className="border-t border-slate-200 pt-3 grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Owner Full Name</label>
              <input
                required
                value={createForm.ownerName}
                onChange={(e) => setCreateForm({ ...createForm, ownerName: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Owner Login Email</label>
              <input
                type="email"
                required
                value={createForm.ownerEmail}
                onChange={(e) => setCreateForm({ ...createForm, ownerEmail: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Owner Password</label>
              <input
                type="password"
                required
                minLength={8}
                value={createForm.ownerPassword}
                onChange={(e) => setCreateForm({ ...createForm, ownerPassword: e.target.value })}
                placeholder="Min 8 chars"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Initial Shop Name</label>
              <input
                value={createForm.initialShopName}
                onChange={(e) => setCreateForm({ ...createForm, initialShopName: e.target.value })}
                placeholder="Optional (defaults to Main Shop)"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Initial Branch Name</label>
              <input
                value={createForm.initialBranchName}
                onChange={(e) => setCreateForm({ ...createForm, initialBranchName: e.target.value })}
                placeholder="Optional (defaults to Head Office)"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={createForm.requirePasswordReset}
              onChange={(e) => setCreateForm({ ...createForm, requirePasswordReset: e.target.checked })}
            />
            Require owner to reset temporary password on first login
          </label>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="px-4 py-2 rounded-xl border border-slate-300 text-sm font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700"
            >
              {saving ? "Onboarding..." : "Create Client Workspace"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Manage Client Modal */}
      <Modal
        open={!!selectedClient}
        onClose={() => setSelectedClient(null)}
        title={selectedClient ? `Manage Client: ${selectedClient.name}` : ""}
        subtitle={selectedClient?.email}
        maxWidth="2xl"
      >
        {selectedClient && (
          <div className="space-y-6">
            {/* Usage Meters */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {Object.values(selectedClient.usage.meters).map((m) => (
                <div key={m.label} className="rounded-xl border border-slate-200 p-3 text-xs">
                  <div className="text-slate-500">{m.label}</div>
                  <div className="text-sm font-bold text-slate-900 mt-0.5">
                    {m.used} / {m.isUnlimited || m.limit < 0 ? "Unlimited" : m.limit}
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-slate-100 mt-1.5 overflow-hidden">
                    <div
                      className={`h-full ${m.isUnlimited || m.limit < 0 ? "bg-emerald-500" : "bg-indigo-600"}`}
                      style={{ width: `${m.isUnlimited || m.limit < 0 ? 18 : m.percentUsed}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>

            {/* Plan & Cycle Control */}
            <div className="rounded-xl border border-slate-200 p-4 space-y-3">
              <div className="text-sm font-semibold text-slate-900">Plan, Duration &amp; Billing</div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <select
                  value={managePlanId}
                  onChange={(e) => setManagePlanId(e.target.value)}
                  className="rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  {plans.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({formatCurrency(p.monthlyPrice)}/mo)
                    </option>
                  ))}
                </select>
                <select
                  value={manageCycle}
                  onChange={(e) => setManageCycle(e.target.value as BillingCycleOption)}
                  className="rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  <option value="MONTHLY">Monthly (30d)</option>
                  <option value="QUARTERLY">Quarterly (90d)</option>
                  <option value="HALF_YEARLY">Half-Yearly (180d)</option>
                  <option value="YEARLY">Yearly (365d)</option>
                  <option value="CUSTOM">Custom Duration</option>
                </select>
                <input
                  type="number"
                  min={1}
                  placeholder="Duration days (optional)"
                  value={manageDurationDays}
                  onChange={(e) => setManageDurationDays(e.target.value)}
                  className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => switchIntoClient(selectedClient.id)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800"
                >
                  <ArrowUpRight className="w-3.5 h-3.5" /> Switch Into Workspace (Audited)
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => runSubAction(selectedClient.id, "CHANGE_PLAN")}
                  className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700"
                >
                  Apply Plan / Upgrade
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => runSubAction(selectedClient.id, "RENEW")}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
                >
                  Renew &amp; Collect Cycle
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => runSubAction(selectedClient.id, "EXTEND")}
                  className="px-3 py-1.5 rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-700 text-xs font-semibold"
                >
                  Extend +14d
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => runSubAction(selectedClient.id, "GENERATE_BILL")}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50"
                >
                  Generate Usage Bill
                </button>
                {selectedClient.status !== "EXPIRED" && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => runSubAction(selectedClient.id, "EXPIRE")}
                    className="px-3 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold"
                  >
                    Mark Expired (Read-Only)
                  </button>
                )}
                {selectedClient.status === "SUSPENDED" || selectedClient.status === "EXPIRED" ? (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => runSubAction(selectedClient.id, "ACTIVATE")}
                    className="px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold"
                  >
                    Reactivate Client
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => setConfirmSuspend(selectedClient)}
                    className="px-3 py-1.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold"
                  >
                    Suspend Client
                  </button>
                )}
              </div>
            </div>

            {/* Assigned Sectors */}
            <div className="rounded-xl border border-slate-200 p-4 space-y-3">
              <div className="text-sm font-semibold text-slate-900">Assigned Business Sectors</div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                {sectors.map((s) => {
                  const checked = assignedSectorIds.includes(s.id);
                  const isPrimary = s.id === selectedClient.primarySector.id;
                  return (
                    <label
                      key={s.id}
                      className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={isPrimary}
                        onChange={() =>
                          setAssignedSectorIds((prev) =>
                            prev.includes(s.id) ? prev.filter((id) => id !== s.id) : [...prev, s.id]
                          )
                        }
                      />
                      <span>
                        {s.name} {isPrimary && "(Primary)"}
                      </span>
                    </label>
                  );
                })}
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={saveClientSectors}
                className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold"
              >
                Save Assigned Sectors
              </button>
            </div>

            {/* Client-Based Shop, Branch & Employee Limits */}
            <div className="rounded-xl border border-slate-200 p-4 space-y-3">
              <div className="text-sm font-semibold text-slate-900">
                Client Organization Quotas (Shops, Branches &amp; Employees)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                {[
                  { key: "maxShops", label: "Allowed Shops" },
                  { key: "maxBranches", label: "Allowed Branches" },
                  { key: "maxEmployees", label: "Allowed Employees" },
                ].map((f) => {
                  const val = clientOrgLimits[f.key as keyof typeof clientOrgLimits];
                  const isUnl = val === "-1" || val === "";
                  return (
                    <div key={f.key} className="rounded-lg border border-slate-200 p-2.5 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <label className="text-slate-600 font-medium">{f.label}</label>
                        <label className="inline-flex items-center gap-1 text-[11px] text-indigo-700 font-semibold">
                          <input
                            type="checkbox"
                            checked={isUnl}
                            onChange={(e) =>
                              setClientOrgLimits({ ...clientOrgLimits, [f.key]: e.target.checked ? "-1" : "5" })
                            }
                          />
                          Unlimited
                        </label>
                      </div>
                      <input
                        type="number"
                        min={1}
                        disabled={isUnl}
                        placeholder={isUnl ? "Unlimited (-1)" : "Enter max count"}
                        value={isUnl ? "" : val}
                        onChange={(e) => setClientOrgLimits({ ...clientOrgLimits, [f.key]: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs disabled:bg-slate-100"
                      />
                    </div>
                  );
                })}
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={saveClientOrgLimits}
                className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800"
              >
                Save Client Limits
              </button>
            </div>

            {/* Subscription Quota & Duration Overrides */}
            <div className="rounded-xl border border-slate-200 p-4 space-y-3">
              <div className="text-sm font-semibold text-slate-900">
                Subscription Duration &amp; Usage Overrides (Optional, -1 = Unlimited)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                {[
                  { key: "customMaxInvoices", label: "Max Invoices" },
                  { key: "customMaxProducts", label: "Max Products" },
                ].map((f) => {
                  const val = customLimits[f.key as keyof typeof customLimits];
                  const isUnl = val === "-1";
                  return (
                    <div key={f.key} className="rounded-lg border border-slate-200 p-2 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <label className="text-slate-600 font-medium">{f.label}</label>
                        <label className="inline-flex items-center gap-1 text-[11px] text-indigo-700 font-semibold">
                          <input
                            type="checkbox"
                            checked={isUnl}
                            onChange={(e) =>
                              setCustomLimits({ ...customLimits, [f.key]: e.target.checked ? "-1" : "" })
                            }
                          />
                          Unlimited
                        </label>
                      </div>
                      <input
                        type="number"
                        min={-1}
                        disabled={isUnl}
                        placeholder={isUnl ? "Unlimited (-1)" : "Plan default"}
                        value={isUnl ? "" : val}
                        onChange={(e) => setCustomLimits({ ...customLimits, [f.key]: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs disabled:bg-slate-100"
                      />
                    </div>
                  );
                })}
                <div className="rounded-lg border border-slate-200 p-2 space-y-1">
                  <label className="block text-slate-600 font-medium">Duration (Days)</label>
                  <input
                    type="number"
                    min={1}
                    placeholder="Cycle default"
                    value={manageDurationDays}
                    onChange={(e) => setManageDurationDays(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                </div>
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={() => runSubAction(selectedClient.id, "UPDATE_LIMITS")}
                className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold hover:bg-slate-50"
              >
                Save Subscription Overrides
              </button>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={!!confirmSuspend}
        onClose={() => setConfirmSuspend(null)}
        onConfirm={() => {
          if (confirmSuspend) void runSubAction(confirmSuspend.id, "SUSPEND");
        }}
        title="Suspend Client Organization?"
        description={`Suspending ${confirmSuspend?.name} will immediately revoke all active user sessions and block API access until reactivated.`}
        confirmLabel="Suspend Client"
        loading={saving}
      />

      <Modal
        open={!!handoverCard}
        onClose={() => setHandoverCard(null)}
        title="Client Onboarding Handover Card"
        subtitle="Share these temporary credentials securely with the business owner."
        maxWidth="md"
      >
        {handoverCard && (
          <div className="space-y-4 text-xs">
            <div className="rounded-2xl bg-slate-950 text-white p-5 space-y-2">
              <div className="text-indigo-300 font-semibold uppercase tracking-wider text-[10px]">
                {handoverCard.sectorName} • {handoverCard.planName}
              </div>
              <div className="text-base font-bold">{handoverCard.businessName}</div>
              <div className="pt-2 border-t border-slate-800 space-y-1 font-mono">
                <div>Portal: {typeof window !== "undefined" ? `${window.location.origin}/login` : "/login"}</div>
                <div>Owner Email: {handoverCard.ownerEmail}</div>
                <div>Temp Password: {handoverCard.tempPassword}</div>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  const text = `NexBill Portal Handover\nBusiness: ${handoverCard.businessName}\nLogin URL: ${window.location.origin}/login\nEmail: ${handoverCard.ownerEmail}\nTemporary Password: ${handoverCard.tempPassword}\n(You will be asked to set a new password on first login.)`;
                  void navigator.clipboard.writeText(text);
                  notify("Handover credentials copied to clipboard", "success");
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 text-white px-4 py-2 font-semibold hover:bg-indigo-700"
              >
                <Copy className="w-3.5 h-3.5" /> Copy Handover Details
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
