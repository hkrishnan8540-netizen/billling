import React from "react";

type BadgeTone = "slate" | "emerald" | "amber" | "rose" | "indigo" | "sky";

const TONE_MAP: Record<BadgeTone, string> = {
  slate: "bg-slate-100/90 text-slate-700 border-slate-200/80",
  emerald: "bg-emerald-50 text-emerald-700 border-emerald-200/80",
  amber: "bg-amber-50 text-amber-800 border-amber-200/80",
  rose: "bg-rose-50 text-rose-700 border-rose-200/80",
  indigo: "bg-blue-50 text-blue-700 border-blue-200/80",
  sky: "bg-sky-50 text-sky-700 border-sky-200/80",
};

const DOT_MAP: Record<BadgeTone, string> = {
  slate: "bg-slate-400",
  emerald: "bg-emerald-500",
  amber: "bg-amber-500",
  rose: "bg-rose-500",
  indigo: "bg-blue-600",
  sky: "bg-sky-500",
};

export function statusTone(status: string): BadgeTone {
  switch (status.toUpperCase()) {
    case "ACTIVE":
    case "PAID":
    case "RECEIVED":
    case "SERVED":
    case "APPROVED":
      return "emerald";
    case "TRIAL":
    case "PARTIALLY_PAID":
    case "PENDING":
    case "PREPARING":
    case "ORDERED":
    case "EXPIRING_SOON":
      return "amber";
    case "SUSPENDED":
    case "CANCELLED":
    case "REFUNDED":
    case "OVERDUE":
    case "PAST_DUE":
    case "EXPIRED":
    case "REJECTED":
      return "rose";
    case "ISSUED":
    case "RETAIL":
    case "VIP":
    case "B2B":
      return "indigo";
    default:
      return "slate";
  }
}

export function Badge({ children, tone = "slate" }: { children: React.ReactNode; tone?: BadgeTone }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold tracking-wide border ${TONE_MAP[tone]}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${DOT_MAP[tone]}`} aria-hidden="true" />
      {children}
    </span>
  );
}
