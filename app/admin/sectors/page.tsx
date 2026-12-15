"use client";

import React, { useCallback, useEffect, useState } from "react";
import { CheckSquare, Layers, Plus, Square } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { ErrorBanner, LoadingState } from "@/components/ui/DataState";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/ToastProvider";
import { SECTOR_MODULES_CATALOG } from "@/lib/constants";

interface SectorItem {
  id: string;
  code: string;
  name: string;
  description: string | null;
  icon: string;
  isActive: boolean;
  modules: string[];
  _count: { tenantSectors: number; shops: number };
}

export default function AdminSectorsPage() {
  const { notify } = useToast();
  const [sectors, setSectors] = useState<SectorItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ code: "", name: "", description: "", modules: "pos_billing, discounts_tax" });

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/sectors");
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Failed to load sectors");
      setSectors(json.sectors);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load sectors");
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

  async function toggleModule(sector: SectorItem, modCode: string) {
    const exists = sector.modules.includes(modCode);
    const nextModules = exists ? sector.modules.filter((m) => m !== modCode) : [...sector.modules, modCode];

    const res = await fetch(`/api/admin/sectors/${sector.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ modules: nextModules }),
    });
    const json = await res.json();
    if (!res.ok) {
      notify(json.error ?? "Failed to update sector modules", "error");
      return;
    }
    notify(`Updated modules for ${sector.name}`, "success");
    load();
  }

  async function toggleActive(sector: SectorItem) {
    const res = await fetch(`/api/admin/sectors/${sector.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !sector.isActive }),
    });
    if (!res.ok) {
      notify("Failed to toggle sector status", "error");
      return;
    }
    notify(`${sector.name} ${sector.isActive ? "disabled" : "enabled"}`, "success");
    load();
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const modules = form.modules
        .split(",")
        .map((m) => m.trim())
        .filter(Boolean);
      const res = await fetch("/api/admin/sectors", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: form.code.toUpperCase(),
          name: form.name,
          description: form.description,
          modules,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        notify(json.error ?? "Failed to create sector", "error");
        return;
      }
      notify(`Created sector ${json.sector.name}`, "success");
      setCreateOpen(false);
      setForm({ code: "", name: "", description: "", modules: "pos_billing, discounts_tax" });
      load();
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <LoadingState label="Loading business sectors..." />;
  if (error) return <ErrorBanner message={error} onRetry={load} />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Business Sectors &amp; Modules</h1>
          <p className="text-sm text-slate-500">
            Configure industry sectors and toggle available billing/inventory modules per sector.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2.5 text-sm font-semibold shadow-xs"
        >
          <Plus className="w-4 h-4" /> Add Business Sector
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {sectors.map((sec) => {
          const catalog = SECTOR_MODULES_CATALOG[sec.code] ?? [];
          const knownCodes = new Set(catalog.map((c) => c.code));
          const extraModules = sec.modules.filter((m) => !knownCodes.has(m));

          return (
            <div key={sec.id} className="rounded-2xl bg-white border border-slate-200 p-6 shadow-xs flex flex-col gap-4">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <Layers className="w-5 h-5 text-indigo-600" />
                    <h2 className="text-lg font-semibold text-slate-900">{sec.name}</h2>
                    <span className="text-xs font-mono px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                      {sec.code}
                    </span>
                  </div>
                  <p className="text-sm text-slate-500 mt-1">{sec.description}</p>
                </div>
                <button type="button" onClick={() => toggleActive(sec)}>
                  <Badge tone={sec.isActive ? "emerald" : "rose"}>{sec.isActive ? "ACTIVE" : "DISABLED"}</Badge>
                </button>
              </div>

              <div className="text-xs text-slate-500 flex gap-4">
                <span>Assigned Clients: <strong className="text-slate-800">{sec._count.tenantSectors}</strong></span>
                <span>Active Shops: <strong className="text-slate-800">{sec._count.shops}</strong></span>
              </div>

              <div className="border-t border-slate-100 pt-3">
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                  Configured Modules
                </div>
                <div className="space-y-2">
                  {catalog.map((mod) => {
                    const enabled = sec.modules.includes(mod.code);
                    return (
                      <button
                        key={mod.code}
                        type="button"
                        onClick={() => toggleModule(sec, mod.code)}
                        className={`w-full flex items-start gap-2.5 text-left rounded-xl border px-3 py-2 text-xs transition-colors ${
                          enabled
                            ? "border-indigo-200 bg-indigo-50/50 text-slate-900"
                            : "border-slate-200 bg-white text-slate-500 hover:bg-slate-50"
                        }`}
                      >
                        {enabled ? (
                          <CheckSquare className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                        ) : (
                          <Square className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                        )}
                        <div>
                          <div className="font-semibold">{mod.name}</div>
                          <div className="text-slate-500">{mod.description}</div>
                        </div>
                      </button>
                    );
                  })}
                  {extraModules.map((m) => (
                    <div
                      key={m}
                      className="flex items-center justify-between rounded-xl border border-indigo-200 bg-indigo-50/40 px-3 py-2 text-xs"
                    >
                      <span className="font-mono text-indigo-800">{m}</span>
                      <button
                        type="button"
                        onClick={() => toggleModule(sec, m)}
                        className="text-rose-600 hover:underline"
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create Business Sector">
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Sector Code</label>
            <input
              required
              value={form.code}
              onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
              placeholder="LOGISTICS"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Sector Name</label>
            <input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Logistics & Freight"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Description</label>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Modules (comma-separated)</label>
            <input
              value={form.modules}
              onChange={(e) => setForm({ ...form, modules: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono"
            />
          </div>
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
              {saving ? "Creating..." : "Create Sector"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
