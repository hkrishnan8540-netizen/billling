"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Edit3, Plus, UserCheck } from "lucide-react";
import { UserRole } from "@prisma/client";
import { Badge } from "@/components/ui/Badge";
import { EmptyState, ErrorBanner, LoadingState } from "@/components/ui/DataState";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/ToastProvider";
import {
  ALL_PERMISSIONS,
  DEFAULT_ROLE_PERMISSIONS,
  Permission,
  PERMISSION_LABELS,
  ROLE_LABELS,
} from "@/lib/constants";

interface BranchOption {
  id: string;
  name: string;
  code: string;
  shop: { name: string };
}

interface EmployeeRow {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  role: UserRole;
  customRoleId: string | null;
  customRole: { id: string; name: string } | null;
  mustResetPassword: boolean;
  permissions: string[];
  isActive: boolean;
  lastLoginAt: string | null;
  branchAccess: Array<{
    branch: { id: string; name: string; code: string };
    shop: { id: string; name: string };
    isPrimary: boolean;
  }>;
}

interface CustomRoleOption {
  id: string;
  name: string;
  description: string | null;
  permissions: string[];
}

const EMPLOYEE_ROLES: UserRole[] = ["BRANCH_MANAGER", "CASHIER", "INVENTORY_STAFF", "ACCOUNTANT"];

export default function EmployeesPage() {
  const { notify } = useToast();
  const [employees, setEmployees] = useState<EmployeeRow[]>([]);
  const [branches, setBranches] = useState<BranchOption[]>([]);
  const [customRoles, setCustomRoles] = useState<CustomRoleOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [roleModalOpen, setRoleModalOpen] = useState(false);
  const [editing, setEditing] = useState<EmployeeRow | null>(null);
  const [saving, setSaving] = useState(false);
  const [customRoleForm, setCustomRoleForm] = useState({
    name: "",
    description: "",
    permissions: ["billing:create", "customers:manage"] as Permission[],
  });
  const [form, setForm] = useState({
    fullName: "",
    email: "",
    phone: "",
    password: "",
    role: "CASHIER" as UserRole,
    customRoleId: "",
    mustResetPassword: true,
    permissions: [...DEFAULT_ROLE_PERMISSIONS.CASHIER] as Permission[],
    branchIds: [] as string[],
    isActive: true,
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [empRes, brRes, crRes] = await Promise.all([
        fetch("/api/tenant/employees"),
        fetch("/api/tenant/branches"),
        fetch("/api/tenant/custom-roles"),
      ]);
      const empJson = await empRes.json();
      const brJson = await brRes.json();
      const crJson = await crRes.json();
      if (!empRes.ok) throw new Error(empJson.error ?? "Failed to load employees");
      setEmployees(empJson.employees);
      setBranches(brJson.branches ?? []);
      setCustomRoles(crJson.customRoles ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load employees");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const id = setTimeout(() => {
      void load();
    }, 0);
    return () => clearTimeout(id);
  }, [load]);

  function openCreate() {
    setEditing(null);
    setForm({
      fullName: "",
      email: "",
      phone: "",
      password: "",
      role: "CASHIER",
      customRoleId: "",
      mustResetPassword: true,
      permissions: [...DEFAULT_ROLE_PERMISSIONS.CASHIER],
      branchIds: branches[0] ? [branches[0].id] : [],
      isActive: true,
    });
    setModalOpen(true);
  }

  function openEdit(emp: EmployeeRow) {
    setEditing(emp);
    setForm({
      fullName: emp.fullName,
      email: emp.email,
      phone: emp.phone ?? "",
      password: "",
      role: emp.role,
      customRoleId: emp.customRoleId ?? "",
      mustResetPassword: emp.mustResetPassword,
      permissions: emp.permissions as Permission[],
      branchIds: emp.branchAccess.map((ba) => ba.branch.id),
      isActive: emp.isActive,
    });
    setModalOpen(true);
  }

  async function handleCreateCustomRole(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/tenant/custom-roles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(customRoleForm),
      });
      const json = await res.json();
      if (!res.ok) {
        notify(json.error ?? "Failed to create custom role", "error");
        return;
      }
      notify(`Created custom role ${json.customRole.name}`, "success");
      setRoleModalOpen(false);
      setCustomRoleForm({ name: "", description: "", permissions: ["billing:create"] });
      load();
    } finally {
      setSaving(false);
    }
  }

  function handleRoleChange(role: UserRole) {
    setForm((prev) => ({
      ...prev,
      role,
      permissions: [...DEFAULT_ROLE_PERMISSIONS[role]],
    }));
  }

  function togglePerm(p: Permission) {
    setForm((prev) => ({
      ...prev,
      permissions: prev.permissions.includes(p)
        ? prev.permissions.filter((x) => x !== p)
        : [...prev.permissions, p],
    }));
  }

  function toggleBranch(branchId: string) {
    setForm((prev) => ({
      ...prev,
      branchIds: prev.branchIds.includes(branchId)
        ? prev.branchIds.filter((id) => id !== branchId)
        : [...prev.branchIds, branchId],
    }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (form.branchIds.length === 0) {
      notify("Select at least one assigned branch", "error");
      return;
    }
    setSaving(true);
    try {
      const url = editing ? `/api/tenant/employees/${editing.id}` : "/api/tenant/employees";
      const method = editing ? "PATCH" : "POST";
      const payload = editing
        ? {
            fullName: form.fullName,
            phone: form.phone || null,
            ...(form.password ? { password: form.password } : {}),
            role: form.role,
            customRoleId: form.customRoleId || null,
            mustResetPassword: form.mustResetPassword,
            permissions: form.permissions,
            branchIds: form.branchIds,
            isActive: form.isActive,
          }
        : { ...form, customRoleId: form.customRoleId || null };

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        notify(json.error ?? "Failed to save employee", "error");
        return;
      }
      notify(editing ? "Employee updated" : "Employee account created", "success");
      setModalOpen(false);
      load();
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <LoadingState label="Loading employees..." />;
  if (error) return <ErrorBanner message={error} onRetry={load} />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Employees &amp; Access Control</h1>
          <p className="text-sm text-slate-500">
            Create staff accounts, assign shop/branch access, and configure granular role permissions.
          </p>
        </div>
        <div className="flex gap-2.5">
          <button
            type="button"
            onClick={() => setRoleModalOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 px-4 py-2.5 text-sm font-semibold"
          >
            <Plus className="w-4 h-4" /> Custom Role
          </button>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2.5 text-sm font-semibold shadow-xs"
          >
            <Plus className="w-4 h-4" /> Add Employee
          </button>
        </div>
      </div>

      {employees.length === 0 ? (
        <EmptyState
          title="No employees added yet"
          description="Add cashiers, branch managers, inventory staff, or accountants with branch-level isolation."
        />
      ) : (
        <div className="rounded-2xl bg-white border border-slate-200 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-5 py-3 font-semibold">Employee</th>
                  <th className="px-5 py-3 font-semibold">Role</th>
                  <th className="px-5 py-3 font-semibold">Assigned Branches</th>
                  <th className="px-5 py-3 font-semibold">Permissions</th>
                  <th className="px-5 py-3 font-semibold">Status</th>
                  <th className="px-5 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {employees.map((emp) => (
                  <tr key={emp.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5">
                      <div className="font-semibold text-slate-900 flex items-center gap-2">
                        <UserCheck className="w-4 h-4 text-slate-400" />
                        {emp.fullName}
                      </div>
                      <div className="text-xs text-slate-500">{emp.email}</div>
                    </td>
                    <td className="px-5 py-3.5">
                      <Badge tone="indigo">{ROLE_LABELS[emp.role]}</Badge>
                    </td>
                    <td className="px-5 py-3.5 text-xs">
                      <div className="flex flex-wrap gap-1">
                        {emp.branchAccess.map((ba) => (
                          <span
                            key={ba.branch.id}
                            className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-medium"
                          >
                            {ba.branch.name}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-5 py-3.5 text-xs text-slate-600">
                      {emp.permissions.length} granted
                    </td>
                    <td className="px-5 py-3.5">
                      <Badge tone={emp.isActive ? "emerald" : "rose"}>
                        {emp.isActive ? "Active" : "Disabled"}
                      </Badge>
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => openEdit(emp)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                      >
                        <Edit3 className="w-3.5 h-3.5" /> Edit
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Employee: ${editing.fullName}` : "Create Employee Account"}
        maxWidth="2xl"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
              <input
                required
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Email</label>
              <input
                type="email"
                required
                disabled={!!editing}
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {editing ? "New Password (optional)" : "Password (min 8 chars)"}
              </label>
              <input
                type="password"
                required={!editing}
                minLength={editing ? undefined : 8}
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Role</label>
              <select
                value={form.role}
                onChange={(e) => handleRoleChange(e.target.value as UserRole)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                {EMPLOYEE_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {ROLE_LABELS[r]}
                  </option>
                ))}
              </select>
            </div>
            {customRoles.length > 0 && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Custom Role Preset</label>
                <select
                  value={form.customRoleId}
                  onChange={(e) => {
                    const cr = customRoles.find((c) => c.id === e.target.value);
                    setForm((prev) => ({
                      ...prev,
                      customRoleId: e.target.value,
                      ...(cr ? { permissions: cr.permissions as Permission[] } : {}),
                    }));
                  }}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  <option value="">None (Use Standard Role)</option>
                  {customRoles.map((cr) => (
                    <option key={cr.id} value={cr.id}>
                      {cr.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="flex items-end pb-1">
              <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={form.mustResetPassword}
                  onChange={(e) => setForm({ ...form, mustResetPassword: e.target.checked })}
                />
                Require password reset on next login
              </label>
            </div>
          </div>

          <div className="border-t border-slate-200 pt-3">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
              Branch Access Isolation (Employee only accesses selected branches)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              {branches.map((br) => (
                <label
                  key={br.id}
                  className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2"
                >
                  <input
                    type="checkbox"
                    checked={form.branchIds.includes(br.id)}
                    onChange={() => toggleBranch(br.id)}
                  />
                  <span>
                    <strong>{br.name}</strong> ({br.shop.name})
                  </span>
                </label>
              ))}
            </div>
          </div>

          <div className="border-t border-slate-200 pt-3">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
              Granular Permissions
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              {ALL_PERMISSIONS.map((p) => (
                <label
                  key={p}
                  className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2"
                >
                  <input
                    type="checkbox"
                    checked={form.permissions.includes(p)}
                    onChange={() => togglePerm(p)}
                  />
                  <span>{PERMISSION_LABELS[p]}</span>
                </label>
              ))}
            </div>
          </div>

          {editing && (
            <label className="flex items-center gap-2 text-xs font-medium">
              <input
                type="checkbox"
                checked={form.isActive}
                onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
              />
              Account Active (uncheck to immediately revoke access)
            </label>
          )}

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-xl border border-slate-300 text-sm font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700"
            >
              {saving ? "Saving..." : editing ? "Update Employee" : "Create Employee"}
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={roleModalOpen} onClose={() => setRoleModalOpen(false)} title="Create Custom Role" maxWidth="lg">
        <form onSubmit={handleCreateCustomRole} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Role Name</label>
            <input
              required
              value={customRoleForm.name}
              onChange={(e) => setCustomRoleForm({ ...customRoleForm, name: e.target.value })}
              placeholder="e.g. Shift Supervisor"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Description</label>
            <input
              value={customRoleForm.description}
              onChange={(e) => setCustomRoleForm({ ...customRoleForm, description: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
            {ALL_PERMISSIONS.map((p) => (
              <label key={p} className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2">
                <input
                  type="checkbox"
                  checked={customRoleForm.permissions.includes(p)}
                  onChange={() =>
                    setCustomRoleForm((prev) => ({
                      ...prev,
                      permissions: prev.permissions.includes(p)
                        ? prev.permissions.filter((x) => x !== p)
                        : [...prev.permissions, p],
                    }))
                  }
                />
                <span>{PERMISSION_LABELS[p]}</span>
              </label>
            ))}
          </div>
          <div className="flex justify-end gap-3">
            <button type="button" onClick={() => setRoleModalOpen(false)} className="px-4 py-2 rounded-xl border border-slate-300 text-sm">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold">
              {saving ? "Saving..." : "Create Custom Role"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
