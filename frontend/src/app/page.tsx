"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  RefreshCw,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  getCached,
  getOverview,
  OVERVIEW_CACHE_KEY,
  type OverviewResponse,
  type SegmentSummary,
} from "@/lib/api";
import {
  formatDays,
  formatGBP,
  formatGBPCompact,
  formatNumber,
  formatPercent,
  formatPercentValue,
} from "@/lib/formatters";
import { RiskValueScatter } from "@/components/RiskValueScatter";
import { SEGMENT_META } from "@/components/SegmentBadge";

const DIAL_RADIUS = 74;
const DIAL_CIRCUMFERENCE = Number((2 * Math.PI * DIAL_RADIUS).toFixed(2));

interface DialTick {
  key: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  major: boolean;
}

const DIAL_TICKS: DialTick[] = Array.from({ length: 60 }, (_, idx) => {
  const angleRad = ((idx * 6 - 90) * Math.PI) / 180;
  const major = idx % 5 === 0;
  const innerR = major ? 56 : 58.5;
  const outerR = 62;
  return {
    key: idx,
    x1: Number((100 + innerR * Math.cos(angleRad)).toFixed(2)),
    y1: Number((100 + innerR * Math.sin(angleRad)).toFixed(2)),
    x2: Number((100 + outerR * Math.cos(angleRad)).toFixed(2)),
    y2: Number((100 + outerR * Math.sin(angleRad)).toFixed(2)),
    major,
  };
});

function SegmentChartTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: SegmentSummary }>;
}) {
  if (!active || !payload || payload.length === 0) {
    return null;
  }
  const seg = payload[0]?.payload;
  if (!seg) {
    return null;
  }
  return (
    <div className="rounded-xl border border-[#E5E7EB] bg-white/95 p-3.5 text-xs text-[#111827] shadow-xl backdrop-blur-md">
      <div className="font-semibold text-[#111827]">{seg.segment}</div>
      <div className="mt-2.5 space-y-1.5 text-[#6B7280] tabular-nums">
        <div className="flex items-center justify-between gap-5">
          <span>Customers</span>
          <span className="font-semibold text-[#111827]">
            {formatNumber(seg.customer_count)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-5">
          <span>Revenue at Risk</span>
          <span className="font-semibold text-[#E11D48]">
            {formatGBP(seg.revenue_at_risk)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-5">
          <span>Total 90d CLV</span>
          <span className="font-semibold text-[#111827]">
            {formatGBP(seg.total_clv)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-5">
          <span>Avg Churn Prob</span>
          <span className="font-semibold text-[#111827]">
            {formatPercentValue(seg.avg_churn_probability)}
          </span>
        </div>
      </div>
    </div>
  );
}

function OverviewSkeleton() {
  return (
    <div
      className="space-y-5"
      role="status"
      aria-busy="true"
      aria-label="Loading executive overview"
    >
      {/* Row 1 Skeleton */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="flex flex-col justify-between rounded-2xl border border-[#E5E7EB] bg-white p-6 sm:p-7 shadow-[0_1px_3px_rgba(16,24,40,0.04),0_4px_12px_rgba(16,24,40,0.02)] lg:col-span-7">
          <div>
            <div className="h-4 w-44 animate-pulse rounded-md bg-[#E5E7EB]" />
            <div className="mt-5 h-12 w-60 animate-pulse rounded-lg bg-[#E5E7EB]" />
            <div className="mt-6 h-[5px] w-full animate-pulse rounded-full bg-[#EAECF0]" />
            <div className="mt-2 ml-auto h-3 w-32 animate-pulse rounded-md bg-[#E5E7EB]" />
          </div>
          <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="h-[68px] animate-pulse rounded-xl border border-[#EAECF0] bg-[#F8F9FB]" />
            <div className="h-[68px] animate-pulse rounded-xl border border-[#EAECF0] bg-[#F8F9FB]" />
          </div>
        </div>

        <div className="flex flex-col justify-between gap-4 lg:col-span-5">
          {[0, 1, 2].map((idx) => (
            <div
              key={idx}
              className="flex flex-1 flex-col justify-between rounded-2xl border border-[#E5E7EB] bg-white px-5 py-4 shadow-[0_1px_3px_rgba(16,24,40,0.04),0_4px_12px_rgba(16,24,40,0.02)]"
            >
              <div>
                <div className="h-3.5 w-32 animate-pulse rounded-md bg-[#E5E7EB]" />
                <div className="mt-2.5 h-7 w-28 animate-pulse rounded-lg bg-[#E5E7EB]" />
              </div>
              <div className="mt-3 space-y-2">
                <div className="h-1 w-full animate-pulse rounded-full bg-[#EAECF0]" />
                <div className="h-3 w-44 animate-pulse rounded-md bg-[#E5E7EB]" />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Row 2 Skeleton */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="h-[380px] rounded-2xl border border-[#E5E7EB] bg-white p-6 shadow-[0_1px_3px_rgba(16,24,40,0.04),0_4px_12px_rgba(16,24,40,0.02)] lg:col-span-8">
          <div className="flex items-start justify-between">
            <div className="space-y-2">
              <div className="h-4 w-56 animate-pulse rounded-md bg-[#E5E7EB]" />
              <div className="h-3 w-72 animate-pulse rounded-md bg-[#E5E7EB]" />
            </div>
            <div className="h-4 w-40 animate-pulse rounded-md bg-[#E5E7EB]" />
          </div>
          <div className="mt-6 h-72 w-full animate-pulse rounded-xl bg-[#F1F3F7]" />
        </div>

        <div className="flex h-[380px] flex-col justify-between rounded-2xl border border-[#E5E7EB] bg-white p-6 shadow-[0_1px_3px_rgba(16,24,40,0.04),0_4px_12px_rgba(16,24,40,0.02)] lg:col-span-4">
          <div className="flex items-start justify-between">
            <div className="space-y-2">
              <div className="h-4 w-32 animate-pulse rounded-md bg-[#E5E7EB]" />
              <div className="h-3 w-36 animate-pulse rounded-md bg-[#E5E7EB]" />
            </div>
            <div className="h-6 w-24 animate-pulse rounded-md bg-[#E5E7EB]" />
          </div>
          <div className="mx-auto h-44 w-44 animate-pulse rounded-full border-[10px] border-[#E5E7EB] bg-[#F8F9FB]" />
          <div className="grid grid-cols-2 gap-3">
            <div className="h-14 animate-pulse rounded-xl border border-[#EAECF0] bg-[#F8F9FB]" />
            <div className="h-14 animate-pulse rounded-xl border border-[#EAECF0] bg-[#F8F9FB]" />
          </div>
        </div>
      </div>

      {/* Row 3 Skeleton */}
      <div className="grid grid-cols-1 items-stretch gap-4 xl:grid-cols-12">
        <div className="rounded-2xl border border-[#E5E7EB] bg-white p-6 shadow-[0_1px_3px_rgba(16,24,40,0.04),0_4px_12px_rgba(16,24,40,0.02)] xl:col-span-5">
          <div className="flex items-center justify-between">
            <div className="space-y-2">
              <div className="h-4 w-40 animate-pulse rounded-md bg-[#E5E7EB]" />
              <div className="h-3 w-56 animate-pulse rounded-md bg-[#E5E7EB]" />
            </div>
            <div className="h-7 w-16 animate-pulse rounded-lg bg-[#E5E7EB]" />
          </div>
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {[0, 1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="h-28 animate-pulse rounded-xl border border-[#EAECF0] bg-[#F8F9FB]"
              />
            ))}
          </div>
        </div>

        <div className="flex flex-col justify-between rounded-2xl border border-[#E5E7EB] bg-white p-6 shadow-[0_1px_3px_rgba(16,24,40,0.04),0_4px_12px_rgba(16,24,40,0.02)] xl:col-span-7">
          <div className="flex items-center justify-between border-b border-[#EAECF0] pb-4">
            <div className="space-y-2">
              <div className="h-4 w-44 animate-pulse rounded-md bg-[#E5E7EB]" />
              <div className="h-3 w-64 animate-pulse rounded-md bg-[#E5E7EB]" />
            </div>
            <div className="h-7 w-36 animate-pulse rounded-lg bg-[#E5E7EB]" />
          </div>
          <div className="my-5 h-36 animate-pulse rounded-xl bg-[#F1F3F7]" />
          <div className="h-11 animate-pulse rounded-xl bg-[#E5E7EB]" />
        </div>
      </div>

      {/* Row 4 Skeleton */}
      <div className="h-[440px] animate-pulse rounded-2xl border border-[#E5E7EB] bg-white p-6 shadow-[0_1px_3px_rgba(16,24,40,0.04),0_4px_12px_rgba(16,24,40,0.02)]" />
    </div>
  );
}

export default function ExecutiveOverviewPage() {
  const [data, setData] = useState<OverviewResponse | null>(() =>
    getCached<OverviewResponse>(OVERVIEW_CACHE_KEY)
  );
  const [loading, setLoading] = useState<boolean>(
    () => getCached<OverviewResponse>(OVERVIEW_CACHE_KEY) === null
  );
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(
    async (signal?: AbortSignal, options?: { silent?: boolean }) => {
      if (!options?.silent) {
        setLoading(true);
      }
      setError(null);
      try {
        const res = await getOverview(signal);
        setData(res);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        setError(
          err instanceof Error
            ? err.message
            : "Failed to load executive overview."
        );
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    const controller = new AbortController();
    const hasCached = getCached<OverviewResponse>(OVERVIEW_CACHE_KEY) !== null;
    loadData(controller.signal, { silent: hasCached });
    return () => controller.abort();
  }, [loadData]);

  const totalCustomers = data?.kpis.total_customers ?? 0;
  const highRiskCount = data?.kpis.high_risk_count ?? 0;
  const activeCustomers = data ? Math.max(0, totalCustomers - highRiskCount) : 0;

  const churnRiskPct = data
    ? Math.max(0, Math.min(100, data.kpis.churn_risk_rate))
    : 0;
  const retentionRate = data ? Math.max(0, Math.min(100, 100 - churnRiskPct)) : 0;
  const dialOffset = Number(
    (DIAL_CIRCUMFERENCE - (retentionRate / 100) * DIAL_CIRCUMFERENCE).toFixed(2)
  );

  const totalPredictedClv = data?.kpis.total_predicted_clv ?? 0;
  const totalRevenueAtRisk = data?.kpis.total_revenue_at_risk ?? 0;
  const riskClvRatioPct =
    totalPredictedClv > 0
      ? Math.max(0, Math.min(100, (totalRevenueAtRisk / totalPredictedClv) * 100))
      : 0;
  const protectedClvRatioPct = Math.max(0, 100 - riskClvRatioPct);

  const lowRiskSharePct =
    totalCustomers > 0
      ? Math.max(0, Math.min(100, (activeCustomers / totalCustomers) * 100))
      : 0;
  const highRiskSharePct =
    totalCustomers > 0
      ? Math.max(0, Math.min(100, (highRiskCount / totalCustomers) * 100))
      : 0;

  return (
    <div className="space-y-5">
      {/* Context-First Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#111827] sm:text-[28px]">
            Executive Overview
          </h1>
          {data ? (
            <p className="mt-1 text-sm text-[#4B5563] tabular-nums">
              90-Day Forecast Horizon &bull;{" "}
              {formatNumber(data.kpis.total_customers)} Active Profiles &bull;
              High-Value CLV Cutoff {formatGBP(data.kpis.clv_threshold)}
            </p>
          ) : loading ? (
            <div
              className="mt-2 h-4 w-80 max-w-full animate-pulse rounded-md bg-[#E5E7EB]"
              aria-hidden="true"
            />
          ) : (
            <p className="mt-1 text-sm text-[#6B7280]">
              90-Day Forecast Horizon
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={() => loadData()}
          disabled={loading}
          className="inline-flex items-center gap-2 self-start rounded-lg border border-[#E5E7EB] bg-white px-3.5 py-2 text-sm font-medium text-[#111827] shadow-[0_1px_2px_rgba(16,24,40,0.04)] transition-colors hover:bg-[#F3F4F6] disabled:opacity-50"
        >
          <RefreshCw
            className={`h-4 w-4 text-[#4B5563] ${loading ? "animate-spin" : ""}`}
            aria-hidden="true"
          />
          Refresh
        </button>
      </div>

      {/* Error banner */}
      {error && (
        <div className="flex flex-col gap-3 rounded-2xl border border-[#FECDD3] bg-[#FFF1F2] p-4 text-sm text-[#9F1239] sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div className="flex items-start gap-2.5">
            <AlertTriangle
              className="mt-0.5 h-4 w-4 shrink-0 text-[#E11D48]"
              aria-hidden="true"
            />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => loadData()}
            className="self-start rounded-lg bg-[#E11D48] px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#BE123C]"
          >
            Retry
          </button>
        </div>
      )}

      {loading && !data ? (
        <OverviewSkeleton />
      ) : data ? (
        <>
          {/* Row 1: Asymmetric Luxury Bento KPI Grid (1 Hero + 3 Stacked Secondary) */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Hero KPI Card */}
            <div className="relative flex flex-col justify-between overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white p-6 shadow-[0_1px_3px_rgba(16,24,40,0.04),0_4px_12px_rgba(16,24,40,0.02)] sm:p-7 lg:col-span-7">
              {/* Whisper-subtle ambient glow (<= 8% opacity) */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0"
                style={{
                  background:
                    "radial-gradient(circle at 12% 14%, rgba(244, 91, 105, 0.08), transparent 52%), radial-gradient(circle at 88% 86%, rgba(16, 185, 129, 0.08), transparent 52%)",
                }}
              />

              <div className="relative z-10">
                <p className="text-sm font-medium text-[#4B5563]">
                  Weighted Revenue at Risk
                </p>
                <p className="mt-4 text-4xl font-semibold tracking-tight text-[#111827] tabular-nums sm:text-5xl">
                  {formatGBP(data.kpis.total_revenue_at_risk)}
                </p>

                {/* Live Proportion Micro-Bar (100% real math) */}
                <div className="mt-6">
                  <div className="flex h-[5px] w-full gap-1 overflow-hidden rounded-full bg-[#EAECF0]">
                    {riskClvRatioPct > 0 && (
                      <div
                        className="h-full rounded-full bg-[#F45B69]"
                        style={{ width: `${riskClvRatioPct}%` }}
                      />
                    )}
                    {protectedClvRatioPct > 0 && (
                      <div
                        className="h-full rounded-full bg-[#10B981]"
                        style={{ width: `${protectedClvRatioPct}%` }}
                      />
                    )}
                  </div>
                  <p className="mt-2 text-right text-xs text-[#6B7280] tabular-nums">
                    {riskClvRatioPct.toFixed(1)}% of 90d CLV at risk
                  </p>
                </div>
              </div>

              {/* Bottom 2 recessed sub-metric tiles */}
              <div className="relative z-10 mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-[#EAECF0] bg-[#F8F9FB]/90 px-4 py-3.5">
                  <p className="text-xs font-medium text-[#6B7280]">
                    High-Risk CLV Exposure
                  </p>
                  <p className="mt-1 text-base font-semibold tracking-tight text-[#111827] tabular-nums">
                    {formatGBP(data.kpis.high_risk_clv_exposure)}
                  </p>
                </div>
                <div className="rounded-xl border border-[#EAECF0] bg-[#F8F9FB]/90 px-4 py-3.5">
                  <p className="text-xs font-medium text-[#6B7280]">
                    Avg Churn Probability
                  </p>
                  <p className="mt-1 text-base font-semibold tracking-tight text-[#111827] tabular-nums">
                    {formatPercentValue(data.kpis.avg_churn_probability)}
                  </p>
                </div>
              </div>
            </div>

            {/* 3 Stacked Precision Secondary Cards */}
            <div className="flex flex-col justify-between gap-4 lg:col-span-5">
              {/* 1. Churn Risk Rate */}
              <div className="flex flex-1 flex-col justify-between rounded-2xl border border-[#E5E7EB] bg-white px-5 py-4 shadow-[0_1px_3px_rgba(16,24,40,0.04),0_4px_12px_rgba(16,24,40,0.02)]">
                <div>
                  <p className="text-xs font-medium text-[#4B5563]">
                    Churn Risk Rate
                  </p>
                  <p className="mt-1.5 text-2xl font-semibold tracking-tight text-[#111827] tabular-nums">
                    {formatPercentValue(data.kpis.churn_risk_rate)}
                  </p>
                </div>
                <div className="mt-3">
                  <div className="flex h-1 w-full gap-1 overflow-hidden rounded-full bg-[#EAECF0]">
                    {churnRiskPct > 0 && (
                      <div
                        className="h-full rounded-full bg-[#F45B69]"
                        style={{ width: `${churnRiskPct}%` }}
                      />
                    )}
                    {retentionRate > 0 && (
                      <div
                        className="h-full rounded-full bg-[#10B981]"
                        style={{ width: `${retentionRate}%` }}
                      />
                    )}
                  </div>
                  <p className="mt-2 text-xs text-[#6B7280] tabular-nums">
                    {formatNumber(data.kpis.high_risk_count)} high-risk customers
                    (≥50%)
                  </p>
                </div>
              </div>

              {/* 2. Total Predicted 90d CLV */}
              <div className="flex flex-1 flex-col justify-between rounded-2xl border border-[#E5E7EB] bg-white px-5 py-4 shadow-[0_1px_3px_rgba(16,24,40,0.04),0_4px_12px_rgba(16,24,40,0.02)]">
                <div>
                  <p className="text-xs font-medium text-[#4B5563]">
                    Total Predicted 90d CLV
                  </p>
                  <p className="mt-1.5 text-2xl font-semibold tracking-tight text-[#111827] tabular-nums">
                    {formatGBP(data.kpis.total_predicted_clv)}
                  </p>
                </div>
                <div className="mt-3">
                  <div className="h-1 w-full overflow-hidden rounded-full bg-[#EAECF0]">
                    <div
                      className="h-full rounded-full bg-[#111827]"
                      style={{ width: `${protectedClvRatioPct}%` }}
                    />
                  </div>
                  <p className="mt-2 text-xs text-[#6B7280] tabular-nums">
                    90-day portfolio forecast &middot; CLV cutoff{" "}
                    {formatGBP(data.kpis.clv_threshold)}
                  </p>
                </div>
              </div>

              {/* 3. Total Customers */}
              <div className="flex flex-1 flex-col justify-between rounded-2xl border border-[#E5E7EB] bg-white px-5 py-4 shadow-[0_1px_3px_rgba(16,24,40,0.04),0_4px_12px_rgba(16,24,40,0.02)]">
                <div>
                  <p className="text-xs font-medium text-[#4B5563]">
                    Total Customers
                  </p>
                  <p className="mt-1.5 text-2xl font-semibold tracking-tight text-[#111827] tabular-nums">
                    {formatNumber(data.kpis.total_customers)}
                  </p>
                </div>
                <div className="mt-3">
                  <div className="flex h-1 w-full gap-1 overflow-hidden rounded-full bg-[#EAECF0]">
                    {lowRiskSharePct > 0 && (
                      <div
                        className="h-full rounded-full bg-[#10B981]"
                        style={{ width: `${lowRiskSharePct}%` }}
                      />
                    )}
                    {highRiskSharePct > 0 && (
                      <div
                        className="h-full rounded-full bg-[#F45B69]"
                        style={{ width: `${highRiskSharePct}%` }}
                      />
                    )}
                  </div>
                  <p className="mt-2 text-xs text-[#6B7280] tabular-nums">
                    {formatNumber(activeCustomers)} low-risk active &middot;{" "}
                    {formatNumber(data.kpis.high_risk_count)} high-risk
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Row 2: Segment Count vs Revenue at Risk + Watch-Dial Retention Health */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Segment Count vs. Revenue at Risk Bar Chart */}
            <div className="rounded-2xl border border-[#E5E7EB] bg-white p-6 shadow-[0_1px_3px_rgba(16,24,40,0.04),0_4px_12px_rgba(16,24,40,0.02)] lg:col-span-8">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <h2 className="text-base font-semibold tracking-tight text-[#111827]">
                    Segment Count vs. Revenue at Risk
                  </h2>
                  <p className="mt-1 text-xs text-[#6B7280]">
                    Customer volume against churn-weighted 90-day revenue
                    exposure (£) across all 4 quadrants.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-4 text-xs text-[#4B5563]">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-sm bg-[#18181B]" />
                    Customers (Count)
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-sm bg-[#F45B69]" />
                    Revenue at Risk (£)
                  </span>
                </div>
              </div>

              <div className="mt-5 h-72 w-full">
                <ResponsiveContainer width="100%" height="100%" debounce={220}>
                  <BarChart
                    data={data.segments}
                    margin={{ top: 10, right: 14, bottom: 8, left: 2 }}
                  >
                    <CartesianGrid
                      vertical={false}
                      stroke="#EAECF0"
                      strokeDasharray="3 3"
                    />
                    <XAxis
                      dataKey="segment"
                      tick={{ fontSize: 11, fill: "#4B5563" }}
                      axisLine={{ stroke: "#E5E7EB" }}
                      tickLine={false}
                      interval={0}
                    />
                    <YAxis
                      yAxisId="left"
                      tick={{ fontSize: 11, fill: "#6B7280" }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v: number) => formatNumber(v)}
                      width={48}
                    />
                    <YAxis
                      yAxisId="right"
                      orientation="right"
                      tick={{ fontSize: 11, fill: "#E11D48" }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v: number) => formatGBPCompact(v)}
                      width={60}
                    />
                    <Tooltip
                      cursor={{ fill: "rgba(17, 24, 39, 0.04)" }}
                      content={<SegmentChartTooltip />}
                    />
                    <Bar
                      yAxisId="left"
                      dataKey="customer_count"
                      name="Customers (Count)"
                      fill="#18181B"
                      radius={[5, 5, 0, 0]}
                      barSize={28}
                      isAnimationActive={false}
                    />
                    <Bar
                      yAxisId="right"
                      dataKey="revenue_at_risk"
                      name="Revenue at Risk (£)"
                      fill="#F45B69"
                      radius={[5, 5, 0, 0]}
                      barSize={28}
                      isAnimationActive={false}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Watch-Dial Retention Health Card */}
            <div className="flex flex-col justify-between rounded-2xl border border-[#E5E7EB] bg-white p-6 shadow-[0_1px_3px_rgba(16,24,40,0.04),0_4px_12px_rgba(16,24,40,0.02)] lg:col-span-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold tracking-tight text-[#111827]">
                    Retention Health
                  </h2>
                  <p className="mt-0.5 text-xs text-[#6B7280]">
                    90-day portfolio stability
                  </p>
                </div>
                <span className="rounded-md border border-[#FECDD3] bg-[#FFF1F2] px-2 py-0.5 text-[11px] font-medium text-[#BE123C] tabular-nums whitespace-nowrap">
                  {formatPercentValue(data.kpis.churn_risk_rate, 1)} churn risk
                </span>
              </div>

              {/* Precision Watch-Dial Gauge */}
              <div className="my-4 flex items-center justify-center">
                <div className="relative flex h-48 w-48 items-center justify-center">
                  <svg
                    viewBox="0 0 200 200"
                    className="h-full w-full"
                    role="img"
                    aria-label={`Portfolio retention rate ${retentionRate.toFixed(1)} percent`}
                  >
                    <defs>
                      <linearGradient
                        id="retentionDialGrad"
                        x1="0%"
                        y1="0%"
                        x2="100%"
                        y2="100%"
                      >
                        <stop offset="0%" stopColor="#059669" />
                        <stop offset="55%" stopColor="#10B981" />
                        <stop offset="100%" stopColor="#34D399" />
                      </linearGradient>
                      <filter
                        id="retentionDialGlow"
                        x="-20%"
                        y="-20%"
                        width="140%"
                        height="140%"
                      >
                        <feDropShadow
                          dx="0"
                          dy="0"
                          stdDeviation="3.5"
                          floodColor="#10B981"
                          floodOpacity="0.25"
                        />
                      </filter>
                    </defs>

                    {/* Outer hairline bezel */}
                    <circle
                      cx="100"
                      cy="100"
                      r="86"
                      fill="none"
                      stroke="#E5E7EB"
                      strokeWidth="1"
                    />

                    {/* 60 radial precision ticks */}
                    {DIAL_TICKS.map((tick) => (
                      <line
                        key={tick.key}
                        x1={tick.x1}
                        y1={tick.y1}
                        x2={tick.x2}
                        y2={tick.y2}
                        stroke={tick.major ? "#9CA3AF" : "#D1D5DB"}
                        strokeWidth={tick.major ? "1.5" : "1"}
                        strokeLinecap="round"
                      />
                    ))}

                    {/* Recessed dial track */}
                    <circle
                      cx="100"
                      cy="100"
                      r={DIAL_RADIUS}
                      fill="none"
                      stroke="#EAECF0"
                      strokeWidth="10"
                    />

                    {/* Active retention arc */}
                    {retentionRate > 0 && (
                      <circle
                        cx="100"
                        cy="100"
                        r={DIAL_RADIUS}
                        fill="none"
                        stroke="url(#retentionDialGrad)"
                        strokeWidth="10"
                        strokeLinecap="round"
                        strokeDasharray={DIAL_CIRCUMFERENCE}
                        strokeDashoffset={dialOffset}
                        transform="rotate(-90 100 100)"
                        filter="url(#retentionDialGlow)"
                      />
                    )}
                  </svg>

                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                    <span className="text-3xl font-semibold tracking-tight text-[#111827] tabular-nums">
                      {retentionRate.toFixed(1)}%
                    </span>
                    <span className="mt-0.5 text-xs font-medium text-[#6B7280]">
                      Retention Rate
                    </span>
                  </div>
                </div>
              </div>

              {/* Bottom 2 recessed stat boxes */}
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-[#EAECF0] bg-[#F8F9FB] px-3.5 py-3">
                  <div className="flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full bg-[#10B981]" />
                    <span className="text-lg font-semibold tracking-tight text-[#111827] tabular-nums">
                      {formatNumber(activeCustomers)}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-[#6B7280]">
                    Active / Low Risk
                  </p>
                </div>

                <div className="rounded-xl border border-[#EAECF0] bg-[#F8F9FB] px-3.5 py-3">
                  <div className="flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full bg-[#F45B69]" />
                    <span className="text-lg font-semibold tracking-tight text-[#111827] tabular-nums">
                      {formatNumber(data.kpis.high_risk_count)}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-[#6B7280]">
                    High-Risk (≥50%)
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Row 3: Retention Segments (2x2 Tiles) + Top 5 VIPs at Risk */}
          <div className="grid grid-cols-1 items-stretch gap-4 xl:grid-cols-12">
            {/* Retention Segments 2x2 Grid */}
            <div className="rounded-2xl border border-[#E5E7EB] bg-white p-6 shadow-[0_1px_3px_rgba(16,24,40,0.04),0_4px_12px_rgba(16,24,40,0.02)] xl:col-span-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold tracking-tight text-[#111827]">
                    Retention Segments
                  </h2>
                  <p className="mt-0.5 text-xs text-[#6B7280]">
                    Click any quadrant to filter the Action Center.
                  </p>
                </div>
                <Link
                  href="/customers"
                  className="shrink-0 rounded-lg border border-[#E5E7EB] bg-[#F8F9FB] px-3 py-1.5 text-xs font-medium text-[#111827] transition-colors hover:bg-[#F1F3F7]"
                >
                  View all
                </Link>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {data.segments.map((seg) => {
                  const meta =
                    SEGMENT_META[seg.segment] ??
                    SEGMENT_META["Stable / Growing"];
                  return (
                    <Link
                      key={seg.segment}
                      href={`/customers?segment=${encodeURIComponent(seg.segment)}`}
                      className="group flex flex-col justify-between rounded-xl border border-[#EAECF0] bg-[#F8F9FB] p-4 transition-colors hover:border-[#D0D5DD] hover:bg-[#F3F4F6]"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-sm font-semibold text-[#111827]">
                          {seg.segment}
                        </span>
                        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-[#E5E7EB] bg-white">
                          <span
                            className={`h-2 w-2 rounded-full ${meta.dotClass}`}
                          />
                        </span>
                      </div>

                      <div className="mt-3 space-y-1 text-xs tabular-nums">
                        <p className="font-medium text-[#1F2937]">
                          {formatNumber(seg.customer_count)} customers
                        </p>
                        <p className="text-[#4B5563]">
                          {formatGBP(seg.total_clv)} CLV
                        </p>
                        <p
                          className={
                            seg.revenue_at_risk > 0
                              ? "text-[#E11D48]"
                              : "text-[#6B7280]"
                          }
                        >
                          {formatGBP(seg.revenue_at_risk)} Risk
                        </p>
                      </div>

                      <div className="mt-3 flex items-center justify-between border-t border-[#EAECF0] pt-2.5 text-[11px] text-[#6B7280] tabular-nums">
                        <span>
                          Avg churn{" "}
                          {formatPercentValue(seg.avg_churn_probability, 1)}
                        </span>
                        <ArrowRight
                          className="h-3.5 w-3.5 text-[#6B7280] transition-transform group-hover:translate-x-0.5 group-hover:text-[#111827]"
                          aria-hidden="true"
                        />
                      </div>
                    </Link>
                  );
                })}
              </div>
            </div>

            {/* Priority Action Table / Status Card: Top 5 VIPs at Risk */}
            <div className="flex flex-col justify-between overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-[0_1px_3px_rgba(16,24,40,0.04),0_4px_12px_rgba(16,24,40,0.02)] xl:col-span-7">
              <div className="flex flex-col gap-3 border-b border-[#EAECF0] px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-base font-semibold tracking-tight text-[#111827]">
                    Top 5 VIPs at Risk
                  </h2>
                  <p className="mt-0.5 text-xs text-[#6B7280] tabular-nums">
                    High-CLV customers (≥ {formatGBP(data.kpis.clv_threshold)})
                    with churn probability ≥ 50%, ranked by revenue at risk.
                  </p>
                </div>
                <Link
                  href="/customers?segment=VIPs%20at%20Risk"
                  className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-lg border border-[#E5E7EB] bg-[#F8F9FB] px-3 py-1.5 text-xs font-medium text-[#111827] transition-colors hover:bg-[#F1F3F7]"
                >
                  View all in Action Center
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>

              {data.top_vips_at_risk.length === 0 ? (
                <div className="flex flex-1 flex-col justify-between p-6">
                  <div className="rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] p-5">
                    <div className="flex items-start gap-3">
                      <CheckCircle2
                        className="mt-0.5 h-5 w-5 shrink-0 text-[#10B981]"
                        aria-hidden="true"
                      />
                      <div>
                        <p className="text-sm font-semibold text-[#065F46]">
                          No VIPs currently at risk
                        </p>
                        <p className="mt-1.5 text-xs leading-relaxed text-[#047857] tabular-nums">
                          All customers with projected 90-day CLV above{" "}
                          {formatGBP(data.kpis.clv_threshold)} currently
                          maintain churn risk below 50% (Champions).
                        </p>
                      </div>
                    </div>
                  </div>

                  <Link
                    href="/customers?sort_by=revenue_at_risk&sort_order=desc"
                    className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-[#111827] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#1F2937]"
                  >
                    View Highest Revenue at Risk
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </div>
              ) : (
                <div className="flex-1 overflow-x-auto">
                  <table className="min-w-full divide-y divide-[#EAECF0] text-sm">
                    <thead className="bg-[#F8F9FB] text-left text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                      <tr>
                        <th className="px-6 py-3.5">Customer ID</th>
                        <th className="px-4 py-3.5">Churn Risk</th>
                        <th className="px-4 py-3.5 text-right">
                          Predicted CLV
                        </th>
                        <th className="px-4 py-3.5 text-right">
                          Revenue at Risk
                        </th>
                        <th className="px-4 py-3.5 text-right">Recency</th>
                        <th className="px-4 py-3.5 text-right">Orders</th>
                        <th className="px-4 py-3.5">Recommended Action</th>
                        <th className="px-6 py-3.5 text-right">Profile</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EAECF0] bg-white">
                      {data.top_vips_at_risk.map((vip) => (
                        <tr
                          key={vip.customer_id}
                          className="transition-colors hover:bg-[#F8F9FB]"
                        >
                          <td className="px-6 py-3.5 font-semibold text-[#111827] tabular-nums">
                            #{vip.customer_id}
                          </td>
                          <td className="px-4 py-3.5 font-semibold text-[#E11D48] tabular-nums">
                            {formatPercent(vip.churn_probability)}
                          </td>
                          <td className="px-4 py-3.5 text-right text-[#1F2937] tabular-nums">
                            {formatGBP(vip.predicted_clv)}
                          </td>
                          <td className="px-4 py-3.5 text-right font-semibold text-[#111827] tabular-nums">
                            {formatGBP(vip.revenue_at_risk)}
                          </td>
                          <td className="px-4 py-3.5 text-right text-[#4B5563] tabular-nums">
                            {formatDays(vip.recency)}
                          </td>
                          <td className="px-4 py-3.5 text-right text-[#4B5563] tabular-nums">
                            {formatNumber(vip.frequency)}
                          </td>
                          <td className="px-4 py-3.5 text-xs text-[#4B5563]">
                            {vip.recommended_action}
                          </td>
                          <td className="px-6 py-3.5 text-right">
                            <Link
                              href={`/customers/${encodeURIComponent(vip.customer_id)}`}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#E5E7EB] bg-[#F8F9FB] px-3 py-1 text-xs font-medium text-[#111827] transition-colors hover:bg-[#111827] hover:text-white"
                            >
                              Inspect 360°
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          {/* Row 4 (Bottom): Risk vs Value Action Matrix */}
          <RiskValueScatter
            data={data.scatter_sample}
            clvThreshold={data.kpis.clv_threshold}
          />
        </>
      ) : null}
    </div>
  );
}
