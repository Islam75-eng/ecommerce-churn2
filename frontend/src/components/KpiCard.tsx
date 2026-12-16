import React from "react";
import type { LucideIcon } from "lucide-react";

type AccentTone =
  | "neutral"
  | "primary"
  | "danger"
  | "success"
  | "warning"
  | "lavender";

type BadgeTone = "mint" | "coral" | "amber" | "sky" | "lavender" | "neutral";

const TONE_STYLES: Record<AccentTone, string> = {
  neutral: "bg-[#F4F3EF] text-[#141414]",
  primary: "bg-[#EEF4FF] text-[#2563EB]",
  danger: "bg-[#FEF2F2] text-[#DC2626]",
  success: "bg-[#EBF8F1] text-[#16A34A]",
  warning: "bg-[#FEF6E7] text-[#D97706]",
  lavender: "bg-[#F3EEFF] text-[#7C3AED]",
};

const BADGE_STYLES: Record<BadgeTone, string> = {
  mint: "bg-[#EBF8F1] text-[#15803D]",
  coral: "bg-[#FEF2F2] text-[#DC2626]",
  amber: "bg-[#FEF6E7] text-[#B45309]",
  sky: "bg-[#EEF4FF] text-[#1D4ED8]",
  lavender: "bg-[#F3EEFF] text-[#7C3AED]",
  neutral: "bg-[#F4F3EF] text-[#575652]",
};

interface KpiCardProps {
  label: string;
  value: string;
  subtitle?: string;
  icon: LucideIcon;
  tone?: AccentTone;
  badge?: string;
  badgeTone?: BadgeTone;
}

export function KpiCard({
  label,
  value,
  subtitle,
  icon: Icon,
  tone = "neutral",
  badge,
  badgeTone = "neutral",
}: KpiCardProps) {
  return (
    <div className="rounded-[24px] border border-[#ECEAE4] bg-white p-6 shadow-[0_2px_12px_rgba(0,0,0,0.03)]">
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-medium text-[#787774]">{label}</p>
        <div
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${TONE_STYLES[tone]}`}
        >
          <Icon className="h-5 w-5" aria-hidden="true" />
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-[28px] font-bold leading-tight tracking-tight text-[#141414] tabular-nums">
          {value}
        </p>
        {badge && (
          <span
            className={`rounded-full px-2.5 py-0.5 text-xs font-medium tabular-nums whitespace-nowrap ${BADGE_STYLES[badgeTone]}`}
          >
            {badge}
          </span>
        )}
      </div>
      {subtitle && (
        <p className="mt-2 truncate text-xs text-[#787774]">{subtitle}</p>
      )}
    </div>
  );
}

export function KpiCardSkeleton() {
  return (
    <div className="rounded-[24px] border border-[#ECEAE4] bg-white p-6 shadow-[0_2px_12px_rgba(0,0,0,0.03)] animate-pulse">
      <div className="flex items-start justify-between">
        <div className="h-4 w-28 rounded-full bg-[#F0EFEA]" />
        <div className="h-10 w-10 rounded-xl bg-[#F0EFEA]" />
      </div>
      <div className="mt-4 flex items-center justify-between gap-2">
        <div className="h-8 w-32 rounded-lg bg-[#F0EFEA]" />
        <div className="h-5 w-20 rounded-full bg-[#F0EFEA]" />
      </div>
      <div className="mt-3 h-3 w-36 rounded-full bg-[#F4F3EF]" />
    </div>
  );
}
