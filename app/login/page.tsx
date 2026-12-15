"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Eye, EyeOff, KeyRound, Loader2, ShieldCheck } from "lucide-react";

const DEMO_ACCOUNTS = [
  { label: "Super Admin", role: "Platform Console", email: "superadmin@nexbill.io", pass: "Admin@12345" },
  { label: "MetroMart Owner", role: "Retail + Wholesale (Growth)", email: "owner@metromart.io", pass: "Owner@12345" },
  { label: "MetroMart Cashier", role: "Branch Cashier (KRM)", email: "cashier@metromart.io", pass: "Staff@12345" },
  { label: "MedCare Owner", role: "Pharmacy (Enterprise)", email: "owner@medcare.io", pass: "Owner@12345" },
  { label: "SpiceGarden Owner", role: "Restaurant (Starter)", email: "owner@spicegarden.io", pass: "Owner@12345" },
  { label: "VoltTech Owner", role: "Electronics (Growth)", email: "owner@volttech.io", pass: "Owner@12345" },
  { label: "Kanchi Silks Owner", role: "Textile (Growth)", email: "owner@kanchisilks.io", pass: "Owner@12345" },
];

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [totpCode, setTotpCode] = useState("");
  const [requiresMfa, setRequiresMfa] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, ...(requiresMfa ? { totpCode } : {}) }),
      });
      const data = await res.json();
      if (data.requiresMfa && !res.ok) {
        setRequiresMfa(true);
        setError(data.error ?? "Enter your 6-digit MFA code");
        return;
      }
      if (data.requiresMfa) {
        setRequiresMfa(true);
        return;
      }
      if (!res.ok) {
        setError(data.error ?? "Sign in failed");
        return;
      }
      router.push(data.redirectTo || "/app");
      router.refresh();
    } catch {
      setError("Network error while signing in");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#f5f7fb] flex flex-col justify-center py-10 px-4 sm:px-6">
      <div className="max-w-4xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200/90 shadow-sm p-6 sm:p-8 flex flex-col justify-between">
          <div>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900 mb-6"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Back to pricing &amp; overview
            </Link>

            <div className="flex items-center gap-3 mb-6">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 flex items-center justify-center text-white shadow-sm">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-xl font-bold text-slate-900 tracking-tight">Sign in to NexBill Cloud</h1>
                <p className="text-xs text-slate-500">
                  Unified billing console for Super Admins, Owners, and Branch Cashiers
                </p>
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="mb-5 rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-800"
              >
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="email" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Email Address
                </label>
                <input
                  id="email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setRequiresMfa(false);
                  }}
                  placeholder="you@company.io"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>

              <div>
                <label htmlFor="password" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 pr-10 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {requiresMfa && (
                <div className="rounded-xl bg-blue-50 border border-blue-200 p-4">
                  <label htmlFor="totpCode" className="block text-xs font-semibold text-blue-900 mb-1.5">
                    Authenticator MFA Code (6 digits)
                  </label>
                  <input
                    id="totpCode"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    value={totpCode}
                    onChange={(e) => setTotpCode(e.target.value)}
                    placeholder="000000"
                    className="w-full rounded-xl border border-blue-300 bg-white px-3.5 py-2 text-sm font-mono tracking-widest"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white py-2.5 text-sm font-semibold shadow-sm disabled:opacity-60 transition-colors"
              >
                {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                {loading ? "Authenticating..." : requiresMfa ? "Verify MFA & Sign In" : "Sign In"}
              </button>
            </form>
          </div>

          <p className="mt-6 text-[11px] text-slate-400">
            Role-based access control, branch isolation, and usage-based quota enforcement active on every request.
          </p>
        </div>

        <div className="lg:col-span-5 bg-[#0b1120] text-slate-200 rounded-2xl p-6 flex flex-col justify-between border border-slate-800">
          <div>
            <div className="flex items-center gap-2 text-blue-400 text-xs font-bold uppercase tracking-wider mb-2">
              <KeyRound className="w-3.5 h-3.5" /> Demo Workspaces
            </div>
            <p className="text-xs text-slate-400 mb-4">
              Click any account below to prefill credentials and inspect its portal:
            </p>
            <div className="space-y-2">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  onClick={() => {
                    setEmail(acc.email);
                    setPassword(acc.pass);
                    setRequiresMfa(false);
                    setError(null);
                  }}
                  className="w-full text-left rounded-xl border border-slate-800 bg-slate-900/80 hover:bg-slate-800/90 hover:border-blue-500/40 px-3.5 py-2 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-white">{acc.label}</span>
                    <span className="text-[10px] font-medium text-blue-300">{acc.role}</span>
                  </div>
                  <div className="text-[11px] font-mono text-slate-400 mt-0.5">{acc.email}</div>
                </button>
              ))}
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-800 text-[11px] text-slate-400">
            4 Usage-Based Plans • Session expires after 7 days or upon suspension.
          </div>
        </div>
      </div>
    </div>
  );
}
