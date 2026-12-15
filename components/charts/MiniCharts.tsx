"use client";

import React, { useState } from "react";
import { formatCurrency } from "@/lib/constants";

export function RevenueAreaChart({
  data,
  currency = "INR",
  height = 190,
}: {
  data: Array<{ label: string; value: number }>;
  currency?: string;
  height?: number;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  if (!data || data.length === 0) {
    return (
      <div className="flex items-center justify-center h-44 text-xs text-slate-400 border border-dashed border-slate-200 rounded-xl bg-slate-50/50">
        No time-series data in selected window
      </div>
    );
  }

  const width = 560;
  const padX = 16;
  const padTop = 18;
  const padBottom = 26;
  const chartW = width - padX * 2;
  const chartH = height - padTop - padBottom;

  const maxVal = Math.max(1, ...data.map((d) => d.value));
  const points = data.map((d, i) => {
    const x = data.length === 1 ? padX + chartW / 2 : padX + (i / (data.length - 1)) * chartW;
    const y = padTop + chartH - (d.value / maxVal) * chartH;
    return { x, y, ...d };
  });

  const linePath = points.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
  const areaPath = `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(padTop + chartH).toFixed(1)} L ${points[0].x.toFixed(1)} ${(padTop + chartH).toFixed(1)} Z`;

  const activePoint = hoverIdx !== null ? points[hoverIdx] : points[points.length - 1];

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between text-xs bg-slate-50 border border-slate-200/70 rounded-lg px-3 py-1.5">
        <span className="text-slate-500 font-medium">
          {activePoint ? activePoint.label : ""}
        </span>
        <span className="font-bold text-blue-700 tabular-nums">
          {activePoint ? formatCurrency(activePoint.value, currency) : ""}
        </span>
      </div>
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto overflow-visible">
        <defs>
          <linearGradient id="nexbillAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#1d4ed8" stopOpacity="0.24" />
            <stop offset="100%" stopColor="#1d4ed8" stopOpacity="0.01" />
          </linearGradient>
        </defs>
        {[0, 0.5, 1].map((t) => {
          const gy = padTop + chartH * (1 - t);
          return (
            <line
              key={t}
              x1={padX}
              x2={width - padX}
              y1={gy}
              y2={gy}
              stroke="#e2e8f0"
              strokeDasharray="3 3"
            />
          );
        })}
        <path d={areaPath} fill="url(#nexbillAreaGrad)" />
        <path d={linePath} fill="none" stroke="#1d4ed8" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
        {points.map((p, i) => (
          <g
            key={p.label + i}
            onMouseEnter={() => setHoverIdx(i)}
            onMouseLeave={() => setHoverIdx(null)}
            className="cursor-pointer"
          >
            <circle cx={p.x} cy={p.y} r="10" fill="transparent" />
            <circle
              cx={p.x}
              cy={p.y}
              r={hoverIdx === i ? "5" : "3"}
              fill={hoverIdx === i ? "#1d4ed8" : "#ffffff"}
              stroke="#1d4ed8"
              strokeWidth="2"
            />
          </g>
        ))}
        <text x={padX} y={height - 6} fontSize="10" fill="#64748b">
          {points[0].label}
        </text>
        {points.length > 1 && (
          <text x={width - padX} y={height - 6} fontSize="10" fill="#64748b" textAnchor="end">
            {points[points.length - 1].label}
          </text>
        )}
      </svg>
    </div>
  );
}

const DONUT_COLORS = ["#1d4ed8", "#059669", "#d97706", "#0284c7", "#7c3aed", "#db2777", "#0d9488"];

export function BreakdownDonut({
  items,
  centerLabel,
  centerValue,
}: {
  items: Array<{ label: string; value: number; displayValue?: string }>;
  centerLabel: string;
  centerValue: string;
}) {
  const total = items.reduce((s, i) => s + Math.max(0, i.value), 0);
  const radius = 50;
  const circumference = 2 * Math.PI * radius;

  const segments = items.reduce<
    Array<{ label: string; value: number; displayValue?: string; color: string; dash: number; offset: number; pct: number }>
  >((acc, item, idx) => {
    const val = Math.max(0, item.value);
    const pct = total > 0 ? val / total : 0;
    const dash = pct * circumference;
    const prevOffset = acc.reduce((sum, seg) => sum + seg.dash, 0);
    acc.push({
      ...item,
      color: DONUT_COLORS[idx % DONUT_COLORS.length],
      dash,
      offset: prevOffset,
      pct: Math.round(pct * 100),
    });
    return acc;
  }, []);

  return (
    <div className="flex flex-col sm:flex-row items-center gap-6">
      <div className="relative w-36 h-36 shrink-0">
        <svg viewBox="0 0 130 130" className="w-full h-full -rotate-90">
          <circle cx="65" cy="65" r={radius} fill="none" stroke="#f1f5f9" strokeWidth="14" />
          {segments.map((seg) => (
            <circle
              key={seg.label}
              cx="65"
              cy="65"
              r={radius}
              fill="none"
              stroke={seg.color}
              strokeWidth="14"
              strokeDasharray={`${seg.dash} ${circumference}`}
              strokeDashoffset={-seg.offset}
              strokeLinecap="butt"
            />
          ))}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
            {centerLabel}
          </span>
          <span className="text-base font-bold text-slate-900 tabular-nums">{centerValue}</span>
        </div>
      </div>

      <div className="flex-1 w-full space-y-2 text-xs">
        {segments.map((seg) => (
          <div key={seg.label} className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: seg.color }} />
              <span className="text-slate-700 font-medium truncate">{seg.label}</span>
            </div>
            <span className="text-slate-900 font-semibold tabular-nums whitespace-nowrap">
              {seg.displayValue ?? `${seg.value} (${seg.pct}%)`}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
