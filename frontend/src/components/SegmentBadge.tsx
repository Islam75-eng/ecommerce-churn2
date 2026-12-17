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
    badgeClass: "bg-[#FFF1F2] text-[#BE123C] border border-[#FECDD3]",
    dotClass: "bg-[#F45B69]",
    borderAccent: "border-l-[#F45B69]",
    shortDesc: "High Churn Risk + High CLV",
  },
  Champions: {
    color: "#10B981",
    badgeClass: "bg-[#ECFDF5] text-[#047857] border border-[#A7F3D0]",
    dotClass: "bg-[#10B981]",
    borderAccent: "border-l-[#10B981]",
    shortDesc: "Low Churn Risk + High CLV",
  },
  "Low-Value at Risk": {
    color: "#D97706",
    badgeClass: "bg-[#FFFBEB] text-[#B45309] border border-[#FDE68A]",
    dotClass: "bg-[#F59E0B]",
    borderAccent: "border-l-[#F59E0B]",
    shortDesc: "High Churn Risk + Lower CLV",
  },
  "Stable / Growing": {
    color: "#64748B",
    badgeClass: "bg-[#F1F5F9] text-[#475569] border border-[#CBD5E1]",
    dotClass: "bg-[#64748B]",
    borderAccent: "border-l-[#64748B]",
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
    badgeClass: "bg-[#F3F4F6] text-[#4B5563] border border-[#E5E7EB]",
    dotClass: "bg-[#6B7280]",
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
