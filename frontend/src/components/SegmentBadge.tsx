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
    badgeClass: "bg-[#FEF2F2] text-[#DC2626]",
    dotClass: "bg-[#EF4444]",
    borderAccent: "border-l-[#EF4444]",
    shortDesc: "High Churn Risk + High CLV",
  },
  Champions: {
    color: "#22C55E",
    badgeClass: "bg-[#ECFDF3] text-[#15803D]",
    dotClass: "bg-[#22C55E]",
    borderAccent: "border-l-[#22C55E]",
    shortDesc: "Low Churn Risk + High CLV",
  },
  "Low-Value at Risk": {
    color: "#F59E0B",
    badgeClass: "bg-[#FFFBEB] text-[#B45309]",
    dotClass: "bg-[#F59E0B]",
    borderAccent: "border-l-[#F59E0B]",
    shortDesc: "High Churn Risk + Lower CLV",
  },
  "Stable / Growing": {
    color: "#3B82F6",
    badgeClass: "bg-[#EFF6FF] text-[#1D4ED8]",
    dotClass: "bg-[#3B82F6]",
    borderAccent: "border-l-[#3B82F6]",
    shortDesc: "Low Churn Risk + Lower CLV",
  },
};

export function getSegmentColor(segment: string): string {
  return SEGMENT_META[segment]?.color ?? "#787774";
}

interface SegmentBadgeProps {
  segment: string;
  size?: "sm" | "md";
}

export function SegmentBadge({ segment, size = "sm" }: SegmentBadgeProps) {
  const meta = SEGMENT_META[segment] ?? {
    badgeClass: "bg-[#F4F3EF] text-[#575652]",
    dotClass: "bg-[#787774]",
  };
  const padding =
    size === "md" ? "px-3.5 py-1.5 text-xs" : "px-3 py-1 text-xs";

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full font-semibold whitespace-nowrap ${padding} ${meta.badgeClass}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`} />
      {segment}
    </span>
  );
}
