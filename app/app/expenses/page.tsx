"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Plus, Wallet } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { EmptyState, ErrorBanner, LoadingState } from "@/components/ui/DataState";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/ToastProvider";
import { formatCurrency } from "@/lib/constants";

interface ExpenseRow {
  id: string;
  category: string;
  title: string;
  vendor: string | null;
  amount: string;
  paymentMethod: string;
  expenseDate: string;
  notes: string | null;
  branch: { id: string; name: string; code: string };
  recordedBy: { fullName: string } | null;
}

interface BranchOption {
  id: string;
  name: string;
}

export default function ExpensesPage() {
  const { notify } = useToast();
  const [expenses, setExpenses] = useState<ExpenseRow[]>([]);
  const [branches, setBranches] = useState<BranchOption[]>([]);
  const [currency, setCurrency] = useState("INR");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    branchId: "",
    category: "Utilities",
    title: "",
    vendor: "",
    amount: 0,
    paymentMethod: "UPI" as "CASH" | "CARD" | "UPI" | "BANK_TRANSFER",
    notes: "",
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [expRes, brRes, meRes] = await Promise.all([
        fetch("/api/tenant/expenses"),
        fetch("/api/tenant/branches"),
        fetch("/api/auth/me"),
      ]);
      const expJson = await expRes.json();
      const brJson = await brRes.json();
      const meJson = await meRes.json();
      if (!expRes.ok) throw new Error(expJson.error ?? "Failed to load expenses");
      setExpenses(expJson.expenses);
      const brList: BranchOption[] = brJson.branches ?? [];
      setBranches(brList);
      if (meRes.ok && meJson.user) setCurrency(meJson.user.currency || "INR");
      setForm((prev) => ({ ...prev, branchId: prev.branchId || brList[0]?.id || "" }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load expenses");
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

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/tenant/expenses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const json = await res.json();
      if (!res.ok) {
        notify(json.error ?? "Failed to record expense", "error");
        return;
      }
      notify("Expense recorded", "success");
      setModalOpen(false);
      setForm({ ...form, title: "", vendor: "", amount: 0, notes: "" });
      load();
    } finally {
      setSaving(false);
    }
  }

  const totalExpenses = expenses.reduce((s, e) => s + Number(e.amount), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Branch Expenses</h1>
          <p className="text-sm text-slate-500">
            Track rent, utilities, logistics, and operating expenses across branches ({formatCurrency(totalExpenses, currency)} total).
          </p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2.5 text-sm font-semibold shadow-xs"
        >
          <Plus className="w-4 h-4" /> Record Expense
        </button>
      </div>

      {loading ? (
        <LoadingState label="Loading expenses..." />
      ) : error ? (
        <ErrorBanner message={error} onRetry={load} />
      ) : expenses.length === 0 ? (
        <EmptyState title="No expenses recorded" description="Record operating expenses to calculate net profit in Reports." />
      ) : (
        <div className="rounded-2xl bg-white border border-slate-200 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-5 py-3 font-semibold">Expense</th>
                  <th className="px-5 py-3 font-semibold">Category</th>
                  <th className="px-5 py-3 font-semibold">Branch</th>
                  <th className="px-5 py-3 font-semibold">Method</th>
                  <th className="px-5 py-3 font-semibold">Date</th>
                  <th className="px-5 py-3 font-semibold text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {expenses.map((exp) => (
                  <tr key={exp.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3">
                      <div className="font-semibold text-slate-900 flex items-center gap-2">
                        <Wallet className="w-4 h-4 text-slate-400" />
                        {exp.title}
                      </div>
                      {exp.vendor && <div className="text-xs text-slate-500">Vendor: {exp.vendor}</div>}
                    </td>
                    <td className="px-5 py-3">
                      <Badge tone="indigo">{exp.category}</Badge>
                    </td>
                    <td className="px-5 py-3 text-slate-700">{exp.branch.name}</td>
                    <td className="px-5 py-3 text-xs font-mono text-slate-600">{exp.paymentMethod}</td>
                    <td className="px-5 py-3 text-xs text-slate-500">
                      {new Date(exp.expenseDate).toLocaleDateString()}
                    </td>
                    <td className="px-5 py-3 text-right font-semibold text-slate-900">
                      {formatCurrency(exp.amount, currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Record Branch Expense">
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Branch</label>
              <select
                value={form.branchId}
                onChange={(e) => setForm({ ...form, branchId: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Category</label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="Rent">Rent</option>
                <option value="Utilities">Utilities</option>
                <option value="Logistics">Logistics</option>
                <option value="Salaries">Salaries</option>
                <option value="Maintenance">Maintenance</option>
                <option value="Supplies">Supplies</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Title</label>
              <input
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="Electricity bill, store rent, courier..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Amount</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Payment Method</label>
              <select
                value={form.paymentMethod}
                onChange={(e) =>
                  setForm({ ...form, paymentMethod: e.target.value as "CASH" | "CARD" | "UPI" | "BANK_TRANSFER" })
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="UPI">UPI</option>
                <option value="CASH">Cash</option>
                <option value="CARD">Card</option>
                <option value="BANK_TRANSFER">Bank Transfer</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Vendor (Optional)</label>
              <input
                value={form.vendor}
                onChange={(e) => setForm({ ...form, vendor: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 rounded-xl border border-slate-300 text-sm">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold">
              {saving ? "Saving..." : "Record Expense"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
