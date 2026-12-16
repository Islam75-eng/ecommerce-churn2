import React from "react";

export const SEGMENT_META: Record<
  string,
  {
    color: string;
    badgeClass: string;
    dotClass: string;
    borderAccent: string;
    shortDesc: string;
  }
> = {
  "VIPs at Risk": {
    color: "#EF4444",
    badgeClass: "bg-red-50 text-red-700 ring-1 ring-inset ring-red-200",
    dotClass: "bg-red-500",
    borderAccent: "border-l-red-500",
    shortDesc: "High Churn Risk + High CLV",
  },
  Champions: {
    color: "#10B981",
    badgeClass: "bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200",
    dotClass: "bg-emerald-500",
    borderAccent: "border-l-emerald-500",
    shortDesc: "Low Churn Risk + High CLV",
  },
  "Low-Value at Risk": {
    color: "#F59E0B",
    badgeClass: "bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-200",
    dotClass: "bg-amber-500",
    borderAccent: "border-l-amber-500",
    shortDesc: "High Churn Risk + Lower CLV",
  },
  "Stable / Growing": {
    color: "#3B82F6",
    badgeClass: "bg-blue-50 text-blue-700 ring-1 ring-inset ring-blue-200",
    dotClass: "bg-blue-500",
    borderAccent: "border-l-blue-500",
    shortDesc: "Low Churn Risk + Lower CLV",
  },
};

export function getSegmentColor(segment: string): string {
  return SEGMENT_META[segment]?.color ?? "#64748B";
}

interface SegmentBadgeProps {
  segment: string;
  size?: "sm" | "md";
}

export function SegmentBadge({ segment, size = "sm" }: SegmentBadgeProps) {
  const meta = SEGMENT_META[segment] ?? {
    badgeClass: "bg-slate-100 text-slate-700 ring-1 ring-inset ring-slate-200",
    dotClass: "bg-slate-500",
  };
  const padding = size === "md" ? "px-3 py-1 text-xs" : "px-2.5 py-0.5 text-xs";

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full font-medium whitespace-nowrap ${padding} ${meta.badgeClass}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`} />
      {segment}
    </span>
  );
}
