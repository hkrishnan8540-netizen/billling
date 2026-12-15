"use client";

import React, { useCallback, useEffect, useState } from "react";
import { KeyRound, Save, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { ErrorBanner, LoadingState } from "@/components/ui/DataState";
import { useToast } from "@/components/ui/ToastProvider";

export default function AdminSettingsPage() {
  const { notify } = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({
    platformName: "NexBill SaaS",
    supportEmail: "support@nexbill.io",
    defaultCurrency: "INR",
    defaultTaxRate: 18,
    invoicePrefix: "INV",
    allowOverageDefault: true,
    requireAdminMfa: false,
    maintenanceMode: false,
  });

  const [mfaEnabled, setMfaEnabled] = useState(false);
  const [mfaSetup, setMfaSetup] = useState<{ secret: string; otpauthUri: string } | null>(null);
  const [mfaCode, setMfaCode] = useState("");
  const [mfaBusy, setMfaBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [res, mfaRes] = await Promise.all([fetch("/api/admin/settings"), fetch("/api/admin/mfa")]);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Failed to load settings");
      setForm({
        platformName: json.settings.platformName,
        supportEmail: json.settings.supportEmail,
        defaultCurrency: json.settings.defaultCurrency,
        defaultTaxRate: Number(json.settings.defaultTaxRate),
        invoicePrefix: json.settings.invoicePrefix,
        allowOverageDefault: json.settings.allowOverageDefault,
        requireAdminMfa: Boolean(json.settings.requireAdminMfa),
        maintenanceMode: json.settings.maintenanceMode,
      });
      if (mfaRes.ok) {
        const mfaJson = await mfaRes.json();
        setMfaEnabled(Boolean(mfaJson.mfaEnabled));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load settings");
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

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const json = await res.json();
      if (!res.ok) {
        notify(json.error ?? "Failed to save settings", "error");
        return;
      }
      notify("Platform settings saved", "success");
    } finally {
      setSaving(false);
    }
  }

  async function startMfaSetup() {
    setMfaBusy(true);
    try {
      const res = await fetch("/api/admin/mfa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "INIT" }),
      });
      const json = await res.json();
      if (res.ok) setMfaSetup(json);
    } finally {
      setMfaBusy(false);
    }
  }

  async function enableMfa(e: React.FormEvent) {
    e.preventDefault();
    if (!mfaSetup) return;
    setMfaBusy(true);
    try {
      const res = await fetch("/api/admin/mfa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "ENABLE", secret: mfaSetup.secret, totpCode: mfaCode }),
      });
      const json = await res.json();
      if (!res.ok) {
        notify(json.error ?? "Invalid verification code", "error");
        return;
      }
      notify("Super Admin TOTP MFA enabled", "success");
      setMfaEnabled(true);
      setMfaSetup(null);
      setMfaCode("");
    } finally {
      setMfaBusy(false);
    }
  }

  async function disableMfa() {
    setMfaBusy(true);
    try {
      const res = await fetch("/api/admin/mfa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "DISABLE" }),
      });
      if (res.ok) {
        notify("Super Admin MFA disabled", "info");
        setMfaEnabled(false);
      }
    } finally {
      setMfaBusy(false);
    }
  }

  if (loading) return <LoadingState label="Loading platform settings..." />;
  if (error) return <ErrorBanner message={error} onRetry={load} />;

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Platform Settings &amp; Security</h1>
        <p className="text-sm text-slate-500">Global defaults for branding, taxation, currency, and Super Admin MFA.</p>
      </div>

      <form onSubmit={handleSave} className="rounded-2xl bg-white border border-slate-200 p-6 shadow-xs space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Platform Name</label>
            <input
              required
              value={form.platformName}
              onChange={(e) => setForm({ ...form, platformName: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Support Email</label>
            <input
              type="email"
              required
              value={form.supportEmail}
              onChange={(e) => setForm({ ...form, supportEmail: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Default Currency</label>
            <input
              required
              value={form.defaultCurrency}
              onChange={(e) => setForm({ ...form, defaultCurrency: e.target.value.toUpperCase() })}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Default Tax Rate (%)</label>
            <input
              type="number"
              step="0.01"
              required
              value={form.defaultTaxRate}
              onChange={(e) => setForm({ ...form, defaultTaxRate: Number(e.target.value) })}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Default Invoice Prefix</label>
            <input
              required
              value={form.invoicePrefix}
              onChange={(e) => setForm({ ...form, invoicePrefix: e.target.value.toUpperCase() })}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono"
            />
          </div>
        </div>

        <div className="pt-2 space-y-2 border-t border-slate-100">
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={form.allowOverageDefault}
              onChange={(e) => setForm({ ...form, allowOverageDefault: e.target.checked })}
            />
            Allow usage-based overage billing by default on new plans
          </label>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={form.maintenanceMode}
              onChange={(e) => setForm({ ...form, maintenanceMode: e.target.checked })}
            />
            Maintenance Mode banner
          </label>
        </div>

        <div className="pt-2 flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white px-5 py-2.5 text-sm font-semibold"
          >
            <Save className="w-4 h-4" />
            {saving ? "Saving..." : "Save Platform Settings"}
          </button>
        </div>
      </form>

      {/* Super Admin TOTP MFA */}
      <div className="rounded-2xl bg-white border border-slate-200 p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-indigo-600" />
            <h2 className="text-base font-bold text-slate-900">Super Admin TOTP Multi-Factor Auth</h2>
          </div>
          <Badge tone={mfaEnabled ? "emerald" : "slate"}>{mfaEnabled ? "MFA ENABLED" : "DISABLED"}</Badge>
        </div>
        <p className="text-xs text-slate-500">
          Protect platform-wide administrative operations with a 6-digit RFC 6238 authenticator app code.
        </p>

        {!mfaEnabled && !mfaSetup && (
          <button
            type="button"
            disabled={mfaBusy}
            onClick={startMfaSetup}
            className="inline-flex items-center gap-2 rounded-xl bg-slate-900 text-white px-4 py-2 text-xs font-semibold"
          >
            <KeyRound className="w-4 h-4" /> Configure TOTP MFA
          </button>
        )}

        {mfaSetup && (
          <form onSubmit={enableMfa} className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-3 text-xs">
            <div>
              <div className="font-semibold text-slate-800">1. Add this secret to Google Authenticator / Authy:</div>
              <div className="mt-1 font-mono bg-white border border-slate-200 rounded-lg px-3 py-2 select-all">
                {mfaSetup.secret}
              </div>
              <div className="mt-1 text-[11px] text-slate-500 break-all">URI: {mfaSetup.otpauthUri}</div>
            </div>
            <div>
              <label className="block font-semibold text-slate-800 mb-1">2. Enter 6-digit verification code:</label>
              <div className="flex gap-2">
                <input
                  required
                  maxLength={6}
                  value={mfaCode}
                  onChange={(e) => setMfaCode(e.target.value)}
                  placeholder="123456"
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono"
                />
                <button
                  type="submit"
                  disabled={mfaBusy}
                  className="rounded-lg bg-indigo-600 text-white px-4 py-1.5 font-semibold"
                >
                  Verify &amp; Enable
                </button>
              </div>
            </div>
          </form>
        )}

        {mfaEnabled && (
          <button
            type="button"
            disabled={mfaBusy}
            onClick={disableMfa}
            className="rounded-xl border border-rose-200 bg-rose-50 text-rose-700 px-4 py-2 text-xs font-semibold"
          >
            Disable Super Admin MFA
          </button>
        )}
      </div>
    </div>
  );
}
