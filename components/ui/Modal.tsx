"use client";

import React, { useEffect } from "react";
import { X } from "lucide-react";

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidth?: "md" | "lg" | "xl" | "2xl" | "4xl";
  printable?: boolean;
  children: React.ReactNode;
}

const WIDTH_CLASSES = {
  md: "max-w-md",
  lg: "max-w-lg",
  xl: "max-w-xl",
  "2xl": "max-w-2xl",
  "4xl": "max-w-4xl",
};

export function Modal({ open, onClose, title, subtitle, maxWidth = "lg", printable = false, children }: ModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className={`${printable ? "print-modal-root" : "no-print"} fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 backdrop-blur-xs p-4 overflow-y-auto`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
    >
      <div
        className={`${printable ? "print-modal-card" : ""} w-full ${WIDTH_CLASSES[maxWidth]} rounded-2xl bg-white shadow-2xl border border-slate-200/90 my-auto max-h-[90vh] flex flex-col overflow-hidden`}
      >
        <div className="no-print flex items-start justify-between gap-4 px-6 py-4 bg-slate-50/70 border-b border-slate-200/80">
          <div>
            <h2 id="modal-title" className="text-base font-bold text-slate-900 tracking-tight">
              {title}
            </h2>
            {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition-colors"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className={`${printable ? "print-modal-body" : ""} p-6 overflow-y-auto`}>{children}</div>
      </div>
    </div>
  );
}
