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
    color: "#F45B69",
    badgeClass: "bg-[#F45B69]/10 text-[#FB7185] border border-[#F45B69]/25",
    dotClass: "bg-[#F45B69] shadow-[0_0_6px_rgba(244,91,105,0.75)]",
    borderAccent: "border-l-[#F45B69]",
    shortDesc: "High Churn Risk + High CLV",
  },
  Champions: {
    color: "#10B981",
    badgeClass: "bg-[#10B981]/10 text-[#34D399] border border-[#10B981]/25",
    dotClass: "bg-[#10B981] shadow-[0_0_6px_rgba(16,185,129,0.7)]",
    borderAccent: "border-l-[#10B981]",
    shortDesc: "Low Churn Risk + High CLV",
  },
  "Low-Value at Risk": {
    color: "#E5B567",
    badgeClass: "bg-[#E5B567]/10 text-[#F0CA86] border border-[#E5B567]/25",
    dotClass: "bg-[#E5B567] shadow-[0_0_6px_rgba(229,181,103,0.65)]",
    borderAccent: "border-l-[#E5B567]",
    shortDesc: "High Churn Risk + Lower CLV",
  },
  "Stable / Growing": {
    color: "#94A3B8",
    badgeClass: "bg-[#94A3B8]/10 text-[#CBD5E1] border border-[#94A3B8]/25",
    dotClass: "bg-[#94A3B8] shadow-[0_0_6px_rgba(148,163,184,0.55)]",
    borderAccent: "border-l-[#94A3B8]",
    shortDesc: "Low Churn Risk + Lower CLV",
  },
};

export function getSegmentColor(segment: string): string {
  return SEGMENT_META[segment]?.color ?? "#94A3B8";
}

interface SegmentBadgeProps {
  segment: string;
  size?: "sm" | "md";
}

export function SegmentBadge({ segment, size = "sm" }: SegmentBadgeProps) {
  const meta = SEGMENT_META[segment] ?? {
    badgeClass: "bg-[#94A3B8]/10 text-[#9BA3B4] border border-[#222530]",
    dotClass: "bg-[#687082]",
  };
  const padding =
    size === "md" ? "px-3 py-1 text-xs" : "px-2.5 py-0.5 text-xs";

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md font-medium whitespace-nowrap ${padding} ${meta.badgeClass}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`} />
      {segment}
    </span>
  );
}
