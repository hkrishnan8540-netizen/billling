"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Plus, Search, Users } from "lucide-react";
import { Badge, statusTone } from "@/components/ui/Badge";
import { EmptyState, ErrorBanner, LoadingState } from "@/components/ui/DataState";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/ToastProvider";
import { formatCurrency } from "@/lib/constants";

interface CustomerRow {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  customerType: "RETAIL" | "B2B" | "PATIENT" | "VIP";
  creditLimit: string;
  outstandingBalance: string;
  loyaltyPoints: number;
  _count: { invoices: number };
}

export default function CustomersPage() {
  const { notify } = useToast();
  const [customers, setCustomers] = useState<CustomerRow[]>([]);
  const [currency, setCurrency] = useState("INR");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    name: "",
    email: "",
    phone: "",
    taxId: "",
    customerType: "RETAIL" as "RETAIL" | "B2B" | "PATIENT" | "VIP",
    creditLimit: 0,
    address: "",
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = search ? `?search=${encodeURIComponent(search)}` : "";
      const [custRes, meRes] = await Promise.all([
        fetch(`/api/tenant/customers${qs}`),
        fetch("/api/auth/me"),
      ]);
      const custJson = await custRes.json();
      const meJson = await meRes.json();
      if (!custRes.ok) throw new Error(custJson.error ?? "Failed to load customers");
      setCustomers(custJson.customers);
      if (meRes.ok && meJson.user) setCurrency(meJson.user.currency || "INR");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load customers");
    } finally {
      setLoading(false);
    }
  }, [search]);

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
      const res = await fetch("/api/tenant/customers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const json = await res.json();
      if (!res.ok) {
        notify(json.error ?? "Failed to create customer", "error");
        return;
      }
      notify("Customer added", "success");
      setModalOpen(false);
      setForm({ name: "", email: "", phone: "", taxId: "", customerType: "RETAIL", creditLimit: 0, address: "" });
      load();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Customers &amp; Receivables</h1>
          <p className="text-sm text-slate-500">
            Manage retail shoppers, B2B accounts, patients, credit limits, and loyalty points.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2.5 text-sm font-semibold shadow-xs"
        >
          <Plus className="w-4 h-4" /> Add Customer
        </button>
      </div>

      <div className="rounded-2xl bg-white border border-slate-200 p-4">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search customer name, phone, or email..."
            className="w-full rounded-xl border border-slate-200 pl-9 pr-3 py-2 text-sm"
          />
        </div>
      </div>

      {loading ? (
        <LoadingState label="Loading customers..." />
      ) : error ? (
        <ErrorBanner message={error} onRetry={load} />
      ) : customers.length === 0 ? (
        <EmptyState title="No customers found" description="Add a customer to track loyalty & credit." />
      ) : (
        <div className="rounded-2xl bg-white border border-slate-200 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-5 py-3 font-semibold">Customer</th>
                  <th className="px-5 py-3 font-semibold">Type</th>
                  <th className="px-5 py-3 font-semibold">Invoices</th>
                  <th className="px-5 py-3 font-semibold">Credit Limit</th>
                  <th className="px-5 py-3 font-semibold">Outstanding Due</th>
                  <th className="px-5 py-3 font-semibold text-right">Loyalty Pts</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {customers.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3">
                      <div className="font-semibold text-slate-900 flex items-center gap-2">
                        <Users className="w-4 h-4 text-slate-400" />
                        {c.name}
                      </div>
                      <div className="text-xs text-slate-500">
                        {[c.phone, c.email].filter(Boolean).join(" • ") || "No contact"}
                      </div>
                    </td>
                    <td className="px-5 py-3">
                      <Badge tone={statusTone(c.customerType)}>{c.customerType}</Badge>
                    </td>
                    <td className="px-5 py-3 text-slate-700">{c._count.invoices}</td>
                    <td className="px-5 py-3 text-slate-700">{formatCurrency(c.creditLimit, currency)}</td>
                    <td className="px-5 py-3 font-semibold text-slate-900">
                      {formatCurrency(c.outstandingBalance, currency)}
                    </td>
                    <td className="px-5 py-3 text-right font-mono text-indigo-600 font-semibold">
                      {c.loyaltyPoints}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Add New Customer">
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Name</label>
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Customer Type</label>
              <select
                value={form.customerType}
                onChange={(e) =>
                  setForm({ ...form, customerType: e.target.value as "RETAIL" | "B2B" | "PATIENT" | "VIP" })
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="RETAIL">Retail</option>
                <option value="B2B">B2B / Wholesale</option>
                <option value="PATIENT">Patient</option>
                <option value="VIP">VIP</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Phone</label>
              <input
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Email</label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Credit Limit</label>
              <input
                type="number"
                min={0}
                value={form.creditLimit}
                onChange={(e) => setForm({ ...form, creditLimit: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Tax ID</label>
              <input
                value={form.taxId}
                onChange={(e) => setForm({ ...form, taxId: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-xl border border-slate-300 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold"
            >
              {saving ? "Saving..." : "Save Customer"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
