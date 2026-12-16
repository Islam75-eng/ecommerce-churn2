import React from "react";
import type { LucideIcon } from "lucide-react";

type AccentTone = "neutral" | "primary" | "danger" | "success" | "warning";

const TONE_STYLES: Record<AccentTone, string> = {
  neutral: "bg-slate-100 text-slate-700",
  primary: "bg-indigo-50 text-indigo-600",
  danger: "bg-red-50 text-red-600",
  success: "bg-emerald-50 text-emerald-600",
  warning: "bg-amber-50 text-amber-600",
};

interface KpiCardProps {
  label: string;
  value: string;
  subtitle?: string;
  icon: LucideIcon;
  tone?: AccentTone;
}

export function KpiCard({
  label,
  value,
  subtitle,
  icon: Icon,
  tone = "neutral",
}: KpiCardProps) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
            {label}
          </p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
            {value}
          </p>
          {subtitle && (
            <p className="mt-1 text-xs text-slate-500 truncate">{subtitle}</p>
          )}
        </div>
        <div
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${TONE_STYLES[tone]}`}
        >
          <Icon className="h-5 w-5" aria-hidden="true" />
        </div>
      </div>
    </div>
  );
}

export function KpiCardSkeleton() {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm animate-pulse">
      <div className="flex items-start justify-between">
        <div className="space-y-2.5">
          <div className="h-3 w-24 rounded bg-slate-200" />
          <div className="h-7 w-32 rounded bg-slate-200" />
          <div className="h-3 w-28 rounded bg-slate-100" />
        </div>
        <div className="h-10 w-10 rounded-lg bg-slate-100" />
      </div>
    </div>
  );
}
