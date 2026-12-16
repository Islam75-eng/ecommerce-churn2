"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Coins,
  RefreshCw,
  ShieldAlert,
  Users,
} from "lucide-react";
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
import { KpiCard, KpiCardSkeleton } from "@/components/KpiCard";
import { SEGMENT_META, SegmentBadge } from "@/components/SegmentBadge";
import { RiskValueScatter } from "@/components/RiskValueScatter";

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
    <div className="rounded-2xl border border-[#262626] bg-[#141414] p-3.5 text-xs text-white shadow-xl">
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
  const ringStroke = retentionRate >= 50 ? "#4ADE80" : "#F87171";

  return (
    <div className="space-y-6">
      {/* Header directly on warm stone canvas */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-[28px] font-bold tracking-tight text-[#141414]">
            Executive Overview
          </h1>
          <p className="mt-1 text-sm text-[#787774]">
            Portfolio-wide 90-day churn exposure, predicted CLV, and 4-quadrant
            retention segments.
          </p>
        </div>
        <button
          type="button"
          onClick={() => loadData()}
          disabled={loading}
          className="inline-flex items-center gap-2 self-start rounded-full border border-[#E5E3DC] bg-white px-4 py-2 text-sm font-medium text-[#141414] shadow-[0_2px_8px_rgba(0,0,0,0.03)] transition hover:bg-[#FAF9F6] disabled:opacity-60"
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
        <div className="flex flex-col gap-3 rounded-[24px] border border-[#FECACA] bg-[#FEF2F2] p-5 text-sm text-[#991B1B] sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#DC2626]" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => loadData()}
            className="self-start rounded-full bg-[#DC2626] px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-[#B91C1C]"
          >
            Retry
          </button>
        </div>
      )}

      {/* KPI Grid */}
      {loading && !data ? (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
          <KpiCardSkeleton />
          <KpiCardSkeleton />
          <KpiCardSkeleton />
          <KpiCardSkeleton />
        </div>
      ) : data ? (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
          <KpiCard
            label="Total Customers"
            value={formatNumber(data.kpis.total_customers)}
            badge={`${formatNumber(activeCustomers)} low-risk`}
            badgeTone="mint"
            subtitle={`CLV high-value cutoff: ${formatGBP(data.kpis.clv_threshold)}`}
            icon={Users}
            tone="primary"
          />
          <KpiCard
            label="Churn Risk Rate"
            value={formatPercentValue(data.kpis.churn_risk_rate)}
            badge={`${formatNumber(data.kpis.high_risk_count)} high-risk`}
            badgeTone="coral"
            subtitle={`${formatNumber(data.kpis.high_risk_count)} customers (≥50% prob)`}
            icon={AlertTriangle}
            tone="warning"
          />
          <KpiCard
            label="Total Predicted 90d CLV"
            value={formatGBP(data.kpis.total_predicted_clv)}
            badge={`Avg ${formatPercentValue(data.kpis.avg_churn_probability, 1)}`}
            badgeTone="sky"
            subtitle={`Avg churn prob: ${formatPercentValue(data.kpis.avg_churn_probability)}`}
            icon={Coins}
            tone="success"
          />
          <KpiCard
            label="Weighted Revenue at Risk"
            value={formatGBP(data.kpis.total_revenue_at_risk)}
            badge={`${formatGBPCompact(data.kpis.high_risk_clv_exposure)} exposure`}
            badgeTone="lavender"
            subtitle={`High-risk CLV exposure: ${formatGBP(data.kpis.high_risk_clv_exposure)}`}
            icon={ShieldAlert}
            tone="lavender"
          />
        </div>
      ) : null}

      {/* Main Analytics Card + Dark Obsidian Retention Health Ring Card */}
      {loading && !data ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="h-[360px] rounded-[24px] border border-[#ECEAE4] bg-white p-6 shadow-[0_2px_12px_rgba(0,0,0,0.03)] animate-pulse lg:col-span-8" />
          <div className="h-[360px] rounded-[24px] bg-[#000000] p-6 shadow-[0_8px_28px_rgba(0,0,0,0.12)] animate-pulse lg:col-span-4" />
        </div>
      ) : data ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="rounded-[24px] border border-[#ECEAE4] bg-white p-6 shadow-[0_2px_12px_rgba(0,0,0,0.03)] lg:col-span-8">
            <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-lg font-bold tracking-tight text-[#141414]">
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
                    tick={{ fontSize: 11, fill: "#DC2626" }}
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
                    radius={[8, 8, 0, 0]}
                    barSize={28}
                    isAnimationActive={false}
                  />
                  <Bar
                    yAxisId="right"
                    dataKey="revenue_at_risk"
                    name="Revenue at Risk (£)"
                    fill="#F87171"
                    radius={[8, 8, 0, 0]}
                    barSize={28}
                    isAnimationActive={false}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Signature Dark Obsidian Retention Health Ring Card */}
          <div className="flex flex-col justify-between rounded-[24px] bg-[#000000] p-6 text-white shadow-[0_8px_28px_rgba(0,0,0,0.12)] lg:col-span-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold tracking-tight text-white">
                  Retention Health
                </h2>
                <p className="mt-0.5 text-xs text-[#8E8E93]">
                  90-day portfolio stability
                </p>
              </div>
              <span className="rounded-full bg-[#2D1C1C] px-2.5 py-1 text-xs font-semibold text-[#F87171] tabular-nums whitespace-nowrap">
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
                    stroke="#262626"
                    strokeWidth="12"
                  />
                  <circle
                    cx="90"
                    cy="90"
                    r={RING_RADIUS}
                    fill="none"
                    stroke={ringStroke}
                    strokeWidth="12"
                    strokeLinecap="round"
                    strokeDasharray={RING_CIRCUMFERENCE}
                    strokeDashoffset={ringOffset}
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="text-3xl font-bold tracking-tight text-white tabular-nums">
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
                <div className="text-xl font-bold tracking-tight text-[#4ADE80] tabular-nums">
                  {formatNumber(activeCustomers)}
                </div>
                <div className="mt-0.5 text-xs text-[#8E8E93]">
                  Active / Low Risk
                </div>
              </div>
              <div className="px-2">
                <div className="text-xl font-bold tracking-tight text-[#F87171] tabular-nums">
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

      {/* Risk vs Value Quadrant Scatter */}
      {loading && !data ? (
        <div className="h-96 rounded-[24px] border border-[#ECEAE4] bg-white p-6 shadow-[0_2px_12px_rgba(0,0,0,0.03)] animate-pulse" />
      ) : data ? (
        <RiskValueScatter
          data={data.scatter_sample}
          clvThreshold={data.kpis.clv_threshold}
        />
      ) : null}

      {/* Bottom Row: Interactive 4-Segment Summary List + Top 5 VIPs at Risk */}
      {data && (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
          {/* Interactive Segment Summary List */}
          <div className="rounded-[24px] border border-[#ECEAE4] bg-white p-6 shadow-[0_2px_12px_rgba(0,0,0,0.03)] xl:col-span-5">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold tracking-tight text-[#141414]">
                  Retention Segments
                </h2>
                <p className="mt-0.5 text-xs text-[#787774]">
                  Click any quadrant to filter the Action Center.
                </p>
              </div>
              <Link
                href="/customers"
                className="rounded-full border border-[#E5E3DC] bg-white px-3 py-1 text-xs font-medium text-[#141414] transition hover:bg-[#FAF9F6]"
              >
                View all
              </Link>
            </div>

            <div className="mt-4 space-y-3">
              {data.segments.map((seg) => {
                const meta =
                  SEGMENT_META[seg.segment] ?? SEGMENT_META["Stable / Growing"];
                return (
                  <Link
                    key={seg.segment}
                    href={`/customers?segment=${encodeURIComponent(seg.segment)}`}
                    className="group flex items-center justify-between rounded-2xl border border-[#F0EFEA] bg-[#FAF9F6]/80 p-4 transition-all hover:border-[#D6D3C9] hover:bg-[#FAF9F6]"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <SegmentBadge segment={seg.segment} />
                        <span className="text-xs text-[#787774]">
                          {meta.shortDesc}
                        </span>
                      </div>
                      <div className="mt-2.5 flex flex-wrap items-baseline gap-x-4 gap-y-1 text-xs text-[#787774] tabular-nums">
                        <span>
                          <strong className="text-sm font-bold text-[#141414]">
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
          <div className="overflow-hidden rounded-[24px] border border-[#ECEAE4] bg-white shadow-[0_2px_12px_rgba(0,0,0,0.03)] xl:col-span-7">
            <div className="flex flex-col gap-2 border-b border-[#F2F1EC] px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-lg font-bold tracking-tight text-[#141414]">
                  Top 5 VIPs at Risk — Priority Action List
                </h2>
                <p className="mt-0.5 text-xs text-[#787774]">
                  High-CLV customers (≥ {formatGBP(data.kpis.clv_threshold)})
                  with churn probability ≥ 50%, ranked by weighted revenue at
                  risk.
                </p>
              </div>
              <Link
                href="/customers?segment=VIPs%20at%20Risk"
                className="inline-flex items-center gap-1.5 self-start rounded-full border border-[#E5E3DC] bg-white px-3.5 py-1.5 text-xs font-medium text-[#141414] transition hover:bg-[#FAF9F6]"
              >
                View all in Action Center
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>

            {data.top_vips_at_risk.length === 0 ? (
              <div className="px-6 py-12 text-center">
                <div className="mx-auto max-w-md rounded-2xl border border-[#ECEAE4] bg-[#FAF9F6] p-6">
                  <p className="text-sm font-semibold text-[#141414]">
                    No customers currently match the VIPs at Risk quadrant.
                  </p>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#787774]">
                    All customers above the {formatGBP(data.kpis.clv_threshold)}{" "}
                    CLV threshold currently carry churn risk below 50%. Inspect{" "}
                    <Link
                      href="/customers?segment=Low-Value%20at%20Risk"
                      className="font-semibold text-[#141414] underline decoration-[#D6D3C9] underline-offset-2 hover:decoration-[#141414]"
                    >
                      Low-Value at Risk
                    </Link>{" "}
                    or{" "}
                    <Link
                      href="/customers?segment=Champions"
                      className="font-semibold text-[#141414] underline decoration-[#D6D3C9] underline-offset-2 hover:decoration-[#141414]"
                    >
                      Champions
                    </Link>{" "}
                    to review active cohorts.
                  </p>
                </div>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-[#F2F1EC] text-sm">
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
                  <tbody className="divide-y divide-[#F2F1EC] bg-white">
                    {data.top_vips_at_risk.map((vip) => (
                      <tr
                        key={vip.customer_id}
                        className="transition-colors hover:bg-[#FAF9F6]"
                      >
                        <td className="px-6 py-3.5 font-semibold text-[#141414] tabular-nums">
                          #{vip.customer_id}
                        </td>
                        <td className="px-4 py-3.5 font-semibold text-[#DC2626] tabular-nums">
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
                            className="inline-flex items-center gap-1 rounded-full border border-[#E5E3DC] bg-white px-3 py-1 text-xs font-semibold text-[#141414] transition hover:bg-[#141414] hover:text-white"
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
      )}
    </div>
  );
}
