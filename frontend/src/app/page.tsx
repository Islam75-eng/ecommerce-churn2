"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowRight, RefreshCw } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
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

const OVERVIEW_SEGMENTS: Record<
  string,
  { badgeClass: string; dotClass: string; shortDesc: string }
> = {
  "VIPs at Risk": {
    badgeClass: "bg-[#FEF2F2] text-[#DC2626]",
    dotClass: "bg-[#EF4444]",
    shortDesc: "High Churn Risk + High CLV",
  },
  Champions: {
    badgeClass: "bg-[#ECFDF5] text-[#047857]",
    dotClass: "bg-[#10B981]",
    shortDesc: "Low Churn Risk + High CLV",
  },
  "Low-Value at Risk": {
    badgeClass: "bg-[#FFFBEB] text-[#B45309]",
    dotClass: "bg-[#F59E0B]",
    shortDesc: "High Churn Risk + Lower CLV",
  },
  "Stable / Growing": {
    badgeClass: "bg-[#EFF6FF] text-[#1D4ED8]",
    dotClass: "bg-[#3B82F6]",
    shortDesc: "Low Churn Risk + Lower CLV",
  },
};

function OverviewSegmentTag({ segment }: { segment: string }) {
  const meta = OVERVIEW_SEGMENTS[segment] ?? {
    badgeClass: "bg-[#F4F3EF] text-[#575652]",
    dotClass: "bg-[#787774]",
    shortDesc: "",
  };
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs font-medium whitespace-nowrap ${meta.badgeClass}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`} />
      {segment}
    </span>
  );
}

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
    <div className="rounded-xl border border-[#262626] bg-[#141414] p-3.5 text-xs text-white shadow-lg">
      <div className="font-semibold text-white">{seg.segment}</div>
      <div className="mt-2 space-y-1 text-[#A1A1AA] tabular-nums">
        <div className="flex justify-between gap-4">
          <span>Customers:</span>
          <span className="font-semibold text-white">
            {formatNumber(seg.customer_count)}
          </span>
        </div>
        <div className="flex justify-between gap-4">
          <span>Revenue at Risk:</span>
          <span className="font-semibold text-[#F87171]">
            {formatGBP(seg.revenue_at_risk)}
          </span>
        </div>
        <div className="flex justify-between gap-4">
          <span>Total 90d CLV:</span>
          <span className="font-semibold text-white">
            {formatGBP(seg.total_clv)}
          </span>
        </div>
        <div className="flex justify-between gap-4">
          <span>Avg Churn Prob:</span>
          <span className="font-semibold text-white">
            {formatPercentValue(seg.avg_churn_probability)}
          </span>
        </div>
      </div>
    </div>
  );
}

const RING_RADIUS = 70;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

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

  const activeCustomers = data
    ? Math.max(0, data.kpis.total_customers - data.kpis.high_risk_count)
    : 0;
  const retentionRate = data
    ? Math.max(0, Math.min(100, 100 - data.kpis.churn_risk_rate))
    : 0;
  const ringOffset =
    RING_CIRCUMFERENCE - (retentionRate / 100) * RING_CIRCUMFERENCE;

  return (
    <div className="space-y-6">
      {/* Context-First Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#141414] sm:text-[28px]">
            Executive Overview
          </h1>
          {data ? (
            <p className="mt-1 text-sm text-[#787774] tabular-nums">
              90-Day Forecast Horizon • {formatNumber(data.kpis.total_customers)}{" "}
              Active Profiles • High-Value CLV Cutoff{" "}
              {formatGBP(data.kpis.clv_threshold)}
            </p>
          ) : loading ? (
            <div
              className="mt-2 h-4 w-80 max-w-full animate-pulse rounded-md bg-[#F0EFEA]"
              aria-hidden="true"
            />
          ) : (
            <p className="mt-1 text-sm text-[#787774]">
              90-Day Forecast Horizon
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={() => loadData()}
          disabled={loading}
          className="inline-flex items-center gap-2 self-start rounded-lg border border-[#E5E3DC] bg-white px-3.5 py-2 text-sm font-medium text-[#141414] transition-colors hover:bg-[#FAF9F6] disabled:opacity-60"
        >
          <RefreshCw
            className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
            aria-hidden="true"
          />
          Refresh
        </button>
      </div>

      {/* Error banner */}
      {error && (
        <div className="flex flex-col gap-3 rounded-2xl border border-[#FECACA] bg-[#FEF2F2] p-4 text-sm text-[#991B1B] sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#EF4444]" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => loadData()}
            className="self-start rounded-lg bg-[#EF4444] px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#DC2626]"
          >
            Retry
          </button>
        </div>
      )}

      {/* Row 1: Asymmetric KPI Block (1 Hero + 3 Secondary) */}
      {loading && !data ? (
        <div
          className="grid grid-cols-1 gap-4 lg:grid-cols-12"
          role="status"
          aria-busy="true"
          aria-label="Loading executive KPIs"
        >
          <div className="flex flex-col justify-between rounded-2xl border border-[#E5E3DC] bg-white p-6 shadow-none animate-pulse lg:col-span-5">
            <div>
              <div className="h-4 w-40 rounded-md bg-[#F0EFEA]" />
              <div className="mt-3 h-10 w-52 rounded-lg bg-[#F0EFEA]" />
            </div>
            <div className="mt-5 grid grid-cols-2 gap-4 border-t border-[#ECEAE4] pt-4">
              <div>
                <div className="h-3 w-28 rounded-md bg-[#F4F3EF]" />
                <div className="mt-2 h-4 w-24 rounded-md bg-[#F0EFEA]" />
              </div>
              <div>
                <div className="h-3 w-28 rounded-md bg-[#F4F3EF]" />
                <div className="mt-2 h-4 w-16 rounded-md bg-[#F0EFEA]" />
              </div>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 lg:col-span-7 lg:grid-cols-2 xl:grid-cols-3">
            <div className="flex h-full flex-col justify-between rounded-xl border border-[#E5E3DC] bg-white p-4 shadow-none animate-pulse xl:p-5">
              <div>
                <div className="h-3.5 w-24 rounded-md bg-[#F0EFEA]" />
                <div className="mt-3 h-7 w-24 rounded-lg bg-[#F0EFEA]" />
              </div>
              <div className="mt-4 h-3 w-28 rounded-md bg-[#F4F3EF]" />
            </div>
            <div className="flex h-full flex-col justify-between rounded-xl border border-[#E5E3DC] bg-white p-4 shadow-none animate-pulse lg:order-3 lg:col-span-2 xl:order-none xl:col-span-1 xl:p-5">
              <div>
                <div className="h-3.5 w-32 rounded-md bg-[#F0EFEA]" />
                <div className="mt-3 h-7 w-32 rounded-lg bg-[#F0EFEA]" />
              </div>
              <div className="mt-4 h-3 w-28 rounded-md bg-[#F4F3EF]" />
            </div>
            <div className="flex h-full flex-col justify-between rounded-xl border border-[#E5E3DC] bg-white p-4 shadow-none animate-pulse xl:p-5">
              <div>
                <div className="h-3.5 w-24 rounded-md bg-[#F0EFEA]" />
                <div className="mt-3 h-7 w-20 rounded-lg bg-[#F0EFEA]" />
              </div>
              <div className="mt-4 h-3 w-28 rounded-md bg-[#F4F3EF]" />
            </div>
          </div>
        </div>
      ) : data ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Hero KPI Card */}
          <div className="flex flex-col justify-between rounded-2xl border border-[#E5E3DC] bg-white p-6 shadow-none lg:col-span-5">
            <div>
              <p className="text-sm font-medium text-[#787774]">
                Weighted Revenue at Risk
              </p>
              <p className="mt-2 text-3xl font-semibold tracking-tight text-[#141414] tabular-nums sm:text-4xl">
                {formatGBP(data.kpis.total_revenue_at_risk)}
              </p>
            </div>
            <div className="mt-5 grid grid-cols-2 gap-4 border-t border-[#ECEAE4] pt-4">
              <div>
                <p className="text-xs text-[#787774]">High-Risk CLV Exposure</p>
                <p className="mt-0.5 text-sm font-semibold text-[#141414] tabular-nums">
                  {formatGBP(data.kpis.high_risk_clv_exposure)}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#787774]">Avg Churn Probability</p>
                <p className="mt-0.5 text-sm font-semibold text-[#141414] tabular-nums">
                  {formatPercentValue(data.kpis.avg_churn_probability)}
                </p>
              </div>
            </div>
          </div>

          {/* 3 Compact Secondary KPI Cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 lg:col-span-7 lg:grid-cols-2 xl:grid-cols-3">
            <div className="flex h-full flex-col justify-between rounded-xl border border-[#E5E3DC] bg-white p-4 shadow-none xl:p-5">
              <div>
                <p className="text-xs font-medium text-[#787774]">
                  Churn Risk Rate
                </p>
                <p className="mt-2 text-xl font-semibold tracking-tight text-[#141414] tabular-nums 2xl:text-2xl">
                  {formatPercentValue(data.kpis.churn_risk_rate)}
                </p>
              </div>
              <p className="mt-4 text-xs text-[#787774] tabular-nums">
                {formatNumber(data.kpis.high_risk_count)} high-risk (≥50%)
              </p>
            </div>

            <div className="flex h-full flex-col justify-between rounded-xl border border-[#E5E3DC] bg-white p-4 shadow-none lg:order-3 lg:col-span-2 xl:order-none xl:col-span-1 xl:p-5">
              <div>
                <p className="text-xs font-medium text-[#787774]">
                  Total Predicted 90d CLV
                </p>
                <p className="mt-2 text-xl font-semibold tracking-tight text-[#141414] tabular-nums 2xl:text-2xl">
                  {formatGBP(data.kpis.total_predicted_clv)}
                </p>
              </div>
              <p className="mt-4 text-xs text-[#787774]">
                90-day portfolio forecast
              </p>
            </div>

            <div className="flex h-full flex-col justify-between rounded-xl border border-[#E5E3DC] bg-white p-4 shadow-none xl:p-5">
              <div>
                <p className="text-xs font-medium text-[#787774]">
                  Total Customers
                </p>
                <p className="mt-2 text-xl font-semibold tracking-tight text-[#141414] tabular-nums 2xl:text-2xl">
                  {formatNumber(data.kpis.total_customers)}
                </p>
              </div>
              <p className="mt-4 text-xs text-[#787774] tabular-nums">
                {formatNumber(activeCustomers)} low-risk active
              </p>
            </div>
          </div>
        </div>
      ) : null}

      {/* Row 2: Segment Count vs Revenue at Risk BarChart + Dark Retention Health Card */}
      {loading && !data ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="h-[360px] rounded-2xl border border-[#E5E3DC] bg-white p-6 shadow-none animate-pulse lg:col-span-8" />
          <div className="h-[360px] rounded-2xl border border-[#262626] bg-[#000000] p-6 shadow-none animate-pulse lg:col-span-4" />
        </div>
      ) : data ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="rounded-2xl border border-[#E5E3DC] bg-white p-6 shadow-none lg:col-span-8">
            <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-base font-semibold tracking-tight text-[#141414]">
                  Segment Count vs. Revenue at Risk
                </h2>
                <p className="mt-0.5 text-xs text-[#787774]">
                  Comparing customer volume against churn-weighted 90-day
                  revenue exposure (£) across all 4 quadrants.
                </p>
              </div>
            </div>
            <div className="mt-5 h-72 w-full">
              <ResponsiveContainer width="100%" height="100%" debounce={220}>
                <BarChart
                  data={data.segments}
                  margin={{ top: 10, right: 16, bottom: 8, left: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#F0EFEA" />
                  <XAxis
                    dataKey="segment"
                    tick={{ fontSize: 11, fill: "#8C8B85" }}
                    axisLine={{ stroke: "#ECEAE4" }}
                    tickLine={false}
                    interval={0}
                  />
                  <YAxis
                    yAxisId="left"
                    tick={{ fontSize: 11, fill: "#141414" }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v: number) => formatNumber(v)}
                    width={50}
                  />
                  <YAxis
                    yAxisId="right"
                    orientation="right"
                    tick={{ fontSize: 11, fill: "#EF4444" }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v: number) => formatGBPCompact(v)}
                    width={62}
                  />
                  <Tooltip
                    cursor={{ fill: "#FAF9F6" }}
                    content={<SegmentChartTooltip />}
                  />
                  <Legend wrapperStyle={{ fontSize: "12px", color: "#787774" }} />
                  <Bar
                    yAxisId="left"
                    dataKey="customer_count"
                    name="Customers"
                    fill="#141414"
                    radius={[6, 6, 0, 0]}
                    barSize={28}
                    isAnimationActive={false}
                  />
                  <Bar
                    yAxisId="right"
                    dataKey="revenue_at_risk"
                    name="Revenue at Risk (£)"
                    fill="#EF4444"
                    radius={[6, 6, 0, 0]}
                    barSize={28}
                    isAnimationActive={false}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Dark Retention Health Ring Card */}
          <div className="flex flex-col justify-between rounded-2xl border border-[#262626] bg-[#000000] p-6 text-white shadow-none lg:col-span-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold tracking-tight text-white">
                  Retention Health
                </h2>
                <p className="mt-0.5 text-xs text-[#8E8E93]">
                  90-day portfolio stability
                </p>
              </div>
              <span className="rounded-md border border-[#3F1D1D] bg-[#241212] px-2 py-1 text-xs font-medium text-[#FCA5A5] tabular-nums whitespace-nowrap">
                {formatPercentValue(data.kpis.churn_risk_rate, 1)} churn risk
              </span>
            </div>

            <div className="my-4 flex items-center justify-center">
              <div className="relative flex h-44 w-44 items-center justify-center">
                <svg
                  viewBox="0 0 180 180"
                  className="h-full w-full -rotate-90"
                  role="img"
                  aria-label={`Portfolio retention rate ${retentionRate.toFixed(1)} percent`}
                >
                  <circle
                    cx="90"
                    cy="90"
                    r={RING_RADIUS}
                    fill="none"
                    stroke="#3F1D1D"
                    strokeWidth="12"
                  />
                  {retentionRate > 0 && (
                    <circle
                      cx="90"
                      cy="90"
                      r={RING_RADIUS}
                      fill="none"
                      stroke="#10B981"
                      strokeWidth="12"
                      strokeLinecap="round"
                      strokeDasharray={RING_CIRCUMFERENCE}
                      strokeDashoffset={ringOffset}
                    />
                  )}
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="text-3xl font-semibold tracking-tight text-white tabular-nums">
                    {retentionRate.toFixed(1)}%
                  </span>
                  <span className="mt-0.5 text-xs font-medium text-[#8E8E93]">
                    Retention Rate
                  </span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 divide-x divide-[#262626] border-t border-[#262626] pt-4 text-center">
              <div className="px-2">
                <div className="text-xl font-semibold tracking-tight text-[#10B981] tabular-nums">
                  {formatNumber(activeCustomers)}
                </div>
                <div className="mt-0.5 text-xs text-[#8E8E93]">
                  Active / Low Risk
                </div>
              </div>
              <div className="px-2">
                <div className="text-xl font-semibold tracking-tight text-[#EF4444] tabular-nums">
                  {formatNumber(data.kpis.high_risk_count)}
                </div>
                <div className="mt-0.5 text-xs text-[#8E8E93]">
                  High-Risk (≥50%)
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* Row 3: Retention Segments + Top 5 VIPs at Risk */}
      {loading && !data ? (
        <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-12">
          <div className="h-[340px] rounded-2xl border border-[#E5E3DC] bg-white p-6 shadow-none animate-pulse xl:col-span-5" />
          <div className="h-[240px] rounded-2xl border border-[#E5E3DC] bg-white p-6 shadow-none animate-pulse xl:col-span-7" />
        </div>
      ) : data ? (
        <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-12">
          {/* Interactive Segment Summary List */}
          <div className="rounded-2xl border border-[#E5E3DC] bg-white p-6 shadow-none xl:col-span-5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold tracking-tight text-[#141414]">
                  Retention Segments
                </h2>
                <p className="mt-0.5 text-xs text-[#787774]">
                  Click any quadrant to filter the Action Center.
                </p>
              </div>
              <Link
                href="/customers"
                className="rounded-lg border border-[#E5E3DC] bg-white px-3 py-1.5 text-xs font-medium text-[#141414] transition-colors hover:bg-[#FAF9F6]"
              >
                View all
              </Link>
            </div>

            <div className="mt-4 space-y-3">
              {data.segments.map((seg) => {
                const meta =
                  OVERVIEW_SEGMENTS[seg.segment] ??
                  OVERVIEW_SEGMENTS["Stable / Growing"];
                return (
                  <Link
                    key={seg.segment}
                    href={`/customers?segment=${encodeURIComponent(seg.segment)}`}
                    className="group flex items-center justify-between rounded-xl border border-[#ECEAE4] bg-[#FAF9F6]/70 p-4 transition-colors hover:border-[#D6D3C9] hover:bg-[#FAF9F6]"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <OverviewSegmentTag segment={seg.segment} />
                        <span className="text-xs text-[#787774]">
                          {meta.shortDesc}
                        </span>
                      </div>
                      <div className="mt-2.5 flex flex-wrap items-baseline gap-x-4 gap-y-1 text-xs text-[#787774] tabular-nums">
                        <span>
                          <strong className="text-sm font-semibold text-[#141414]">
                            {formatNumber(seg.customer_count)}
                          </strong>{" "}
                          customers
                        </span>
                        <span>
                          Risk:{" "}
                          <strong className="font-semibold text-[#141414]">
                            {formatGBP(seg.revenue_at_risk)}
                          </strong>
                        </span>
                        <span>
                          Avg Churn:{" "}
                          <strong className="font-semibold text-[#141414]">
                            {formatPercentValue(seg.avg_churn_probability, 1)}
                          </strong>
                        </span>
                      </div>
                    </div>
                    <ArrowRight
                      className="h-4 w-4 shrink-0 text-[#8C8B85] transition-transform group-hover:translate-x-0.5 group-hover:text-[#141414]"
                      aria-hidden="true"
                    />
                  </Link>
                );
              })}
            </div>
          </div>

          {/* Priority Action Table: Top 5 VIPs at Risk */}
          <div className="overflow-hidden rounded-2xl border border-[#E5E3DC] bg-white shadow-none xl:col-span-7">
            <div className="flex flex-col gap-2 border-b border-[#ECEAE4] px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-base font-semibold tracking-tight text-[#141414]">
                  Top 5 VIPs at Risk — Priority Action List
                </h2>
                <p className="mt-0.5 text-xs text-[#787774] tabular-nums">
                  High-CLV customers (≥ {formatGBP(data.kpis.clv_threshold)})
                  with churn probability ≥ 50%, ranked by weighted revenue at
                  risk.
                </p>
              </div>
              <Link
                href="/customers?segment=VIPs%20at%20Risk"
                className="inline-flex items-center gap-1.5 self-start rounded-lg border border-[#E5E3DC] bg-white px-3 py-1.5 text-xs font-medium text-[#141414] transition-colors hover:bg-[#FAF9F6]"
              >
                View all in Action Center
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>

            {data.top_vips_at_risk.length === 0 ? (
              <div className="p-6">
                <div className="rounded-xl border border-[#ECEAE4] bg-[#FAF9F6] p-5">
                  <p className="text-sm font-semibold text-[#141414]">
                    No VIPs currently at risk
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-[#787774] tabular-nums">
                    0 customers currently exceed both the high-risk (≥50%) and
                    high-CLV (≥{formatGBP(data.kpis.clv_threshold)}) cutoffs.
                  </p>
                  <Link
                    href="/customers?sort_by=revenue_at_risk&sort_order=desc"
                    className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[#141414] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-[#262626]"
                  >
                    View Highest Revenue at Risk
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-[#ECEAE4] text-sm">
                  <thead className="bg-[#FAF9F6] text-left text-xs font-semibold uppercase tracking-wider text-[#787774]">
                    <tr>
                      <th className="px-6 py-3.5">Customer ID</th>
                      <th className="px-4 py-3.5">Churn Risk</th>
                      <th className="px-4 py-3.5 text-right">Predicted CLV</th>
                      <th className="px-4 py-3.5 text-right">Revenue at Risk</th>
                      <th className="px-4 py-3.5 text-right">Recency</th>
                      <th className="px-4 py-3.5 text-right">Orders</th>
                      <th className="px-4 py-3.5">Recommended Action</th>
                      <th className="px-6 py-3.5 text-right">Profile</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ECEAE4] bg-white">
                    {data.top_vips_at_risk.map((vip) => (
                      <tr
                        key={vip.customer_id}
                        className="transition-colors hover:bg-[#FAF9F6]"
                      >
                        <td className="px-6 py-3.5 font-semibold text-[#141414] tabular-nums">
                          #{vip.customer_id}
                        </td>
                        <td className="px-4 py-3.5 font-semibold text-[#EF4444] tabular-nums">
                          {formatPercent(vip.churn_probability)}
                        </td>
                        <td className="px-4 py-3.5 text-right text-[#141414] tabular-nums">
                          {formatGBP(vip.predicted_clv)}
                        </td>
                        <td className="px-4 py-3.5 text-right font-semibold text-[#141414] tabular-nums">
                          {formatGBP(vip.revenue_at_risk)}
                        </td>
                        <td className="px-4 py-3.5 text-right text-[#787774] tabular-nums">
                          {formatDays(vip.recency)}
                        </td>
                        <td className="px-4 py-3.5 text-right text-[#787774] tabular-nums">
                          {formatNumber(vip.frequency)}
                        </td>
                        <td className="px-4 py-3.5 text-xs text-[#787774]">
                          {vip.recommended_action}
                        </td>
                        <td className="px-6 py-3.5 text-right">
                          <Link
                            href={`/customers/${encodeURIComponent(vip.customer_id)}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#E5E3DC] bg-white px-3 py-1 text-xs font-medium text-[#141414] transition-colors hover:bg-[#141414] hover:text-white"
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
      ) : null}

      {/* Row 4 (Bottom): Risk vs Value Quadrant Scatter */}
      {loading && !data ? (
        <div className="h-[420px] rounded-2xl border border-[#E5E3DC] bg-white p-6 shadow-none animate-pulse" />
      ) : data ? (
        <RiskValueScatter
          data={data.scatter_sample}
          clvThreshold={data.kpis.clv_threshold}
        />
      ) : null}
    </div>
  );
}
