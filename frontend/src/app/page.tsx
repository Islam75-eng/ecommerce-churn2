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
import { getOverview, type OverviewResponse, type SegmentSummary } from "@/lib/api";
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
    <div className="rounded-lg border border-slate-200 bg-white p-3 text-xs shadow-lg">
      <div className="font-semibold text-slate-900">{seg.segment}</div>
      <div className="mt-1.5 space-y-1 text-slate-600 tabular-nums">
        <div className="flex justify-between gap-4">
          <span>Customers:</span>
          <span className="font-medium text-slate-900">
            {formatNumber(seg.customer_count)}
          </span>
        </div>
        <div className="flex justify-between gap-4">
          <span>Revenue at Risk:</span>
          <span className="font-medium text-slate-900">
            {formatGBP(seg.revenue_at_risk)}
          </span>
        </div>
        <div className="flex justify-between gap-4">
          <span>Total 90d CLV:</span>
          <span className="font-medium text-slate-900">
            {formatGBP(seg.total_clv)}
          </span>
        </div>
        <div className="flex justify-between gap-4">
          <span>Avg Churn Prob:</span>
          <span className="font-medium text-slate-900">
            {formatPercentValue(seg.avg_churn_probability)}
          </span>
        </div>
      </div>
    </div>
  );
}

export default function ExecutiveOverviewPage() {
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    try {
      const res = await getOverview(signal);
      setData(res);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return;
      }
      setError(
        err instanceof Error ? err.message : "Failed to load executive overview."
      );
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadData(controller.signal);
    return () => controller.abort();
  }, [loadData]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Executive Overview
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Portfolio-wide 90-day churn exposure, predicted CLV, and 4-quadrant
            retention segments.
          </p>
        </div>
        <button
          type="button"
          onClick={() => loadData()}
          disabled={loading}
          className="inline-flex items-center gap-2 self-start rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-60"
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
        <div className="flex flex-col gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => loadData()}
            className="self-start rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
          >
            Retry
          </button>
        </div>
      )}

      {/* KPI Grid */}
      {loading && !data ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <KpiCardSkeleton />
          <KpiCardSkeleton />
          <KpiCardSkeleton />
          <KpiCardSkeleton />
        </div>
      ) : data ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <KpiCard
            label="Total Customers"
            value={formatNumber(data.kpis.total_customers)}
            subtitle={`CLV high-value cutoff: ${formatGBP(data.kpis.clv_threshold)}`}
            icon={Users}
            tone="primary"
          />
          <KpiCard
            label="Churn Risk Rate"
            value={formatPercentValue(data.kpis.churn_risk_rate)}
            subtitle={`${formatNumber(data.kpis.high_risk_count)} high-risk (≥50% prob)`}
            icon={AlertTriangle}
            tone="warning"
          />
          <KpiCard
            label="Total Predicted 90d CLV"
            value={formatGBP(data.kpis.total_predicted_clv)}
            subtitle={`Avg churn prob: ${formatPercentValue(data.kpis.avg_churn_probability)}`}
            icon={Coins}
            tone="success"
          />
          <KpiCard
            label="Weighted Revenue at Risk"
            value={formatGBP(data.kpis.total_revenue_at_risk)}
            subtitle={`High-risk CLV exposure: ${formatGBP(data.kpis.high_risk_clv_exposure)}`}
            icon={ShieldAlert}
            tone="danger"
          />
        </div>
      ) : null}

      {/* 4-Segment Breakdown */}
      {loading && !data ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="h-80 rounded-xl border border-slate-200 bg-white p-5 shadow-sm animate-pulse lg:col-span-7" />
          <div className="h-80 rounded-xl border border-slate-200 bg-white p-5 shadow-sm animate-pulse lg:col-span-5" />
        </div>
      ) : data ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-7">
            <h2 className="text-base font-semibold text-slate-900">
              Segment Count vs. Revenue at Risk
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Comparing customer volume against churn-weighted 90-day revenue
              exposure (£) across all 4 quadrants.
            </p>
            <div className="mt-4 h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={data.segments}
                  margin={{ top: 10, right: 16, bottom: 8, left: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis
                    dataKey="segment"
                    tick={{ fontSize: 11, fill: "#475569" }}
                    interval={0}
                  />
                  <YAxis
                    yAxisId="left"
                    tick={{ fontSize: 11, fill: "#4F46E5" }}
                    tickFormatter={(v: number) => formatNumber(v)}
                    width={50}
                  />
                  <YAxis
                    yAxisId="right"
                    orientation="right"
                    tick={{ fontSize: 11, fill: "#EF4444" }}
                    tickFormatter={(v: number) => formatGBPCompact(v)}
                    width={62}
                  />
                  <Tooltip content={<SegmentChartTooltip />} />
                  <Legend wrapperStyle={{ fontSize: "12px" }} />
                  <Bar
                    yAxisId="left"
                    dataKey="customer_count"
                    name="Customers"
                    fill="#4F46E5"
                    radius={[4, 4, 0, 0]}
                    barSize={28}
                  />
                  <Bar
                    yAxisId="right"
                    dataKey="revenue_at_risk"
                    name="Revenue at Risk (£)"
                    fill="#EF4444"
                    radius={[4, 4, 0, 0]}
                    barSize={28}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Interactive Segment Cards */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:col-span-5 lg:grid-cols-1">
            {data.segments.map((seg) => {
              const meta = SEGMENT_META[seg.segment] ?? SEGMENT_META["Stable / Growing"];
              return (
                <Link
                  key={seg.segment}
                  href={`/customers?segment=${encodeURIComponent(seg.segment)}`}
                  className={`group flex items-center justify-between rounded-xl border border-slate-200 border-l-4 ${meta.borderAccent} bg-white p-4 shadow-sm transition-all hover:border-indigo-300 hover:shadow-md`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <SegmentBadge segment={seg.segment} />
                      <span className="text-xs text-slate-400">
                        {meta.shortDesc}
                      </span>
                    </div>
                    <div className="mt-2 flex flex-wrap items-baseline gap-x-4 gap-y-1 text-xs text-slate-600 tabular-nums">
                      <span>
                        <strong className="text-sm font-semibold text-slate-900">
                          {formatNumber(seg.customer_count)}
                        </strong>{" "}
                        customers
                      </span>
                      <span>
                        Risk:{" "}
                        <strong className="font-semibold text-slate-900">
                          {formatGBP(seg.revenue_at_risk)}
                        </strong>
                      </span>
                      <span>
                        Avg Churn:{" "}
                        <strong className="font-semibold text-slate-900">
                          {formatPercentValue(seg.avg_churn_probability, 1)}
                        </strong>
                      </span>
                    </div>
                  </div>
                  <ArrowRight
                    className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-indigo-600"
                    aria-hidden="true"
                  />
                </Link>
              );
            })}
          </div>
        </div>
      ) : null}

      {/* Risk vs Value Quadrant Scatter */}
      {loading && !data ? (
        <div className="h-96 rounded-xl border border-slate-200 bg-white p-5 shadow-sm animate-pulse" />
      ) : data ? (
        <RiskValueScatter
          data={data.scatter_sample}
          clvThreshold={data.kpis.clv_threshold}
        />
      ) : null}

      {/* Priority Action Table: Top 5 VIPs at Risk */}
      {data && (
        <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-col gap-2 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Top 5 VIPs at Risk — Priority Action List
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                High-CLV customers (≥ {formatGBP(data.kpis.clv_threshold)}) with
                churn probability ≥ 50%, ranked by weighted revenue at risk.
              </p>
            </div>
            <Link
              href="/customers?segment=VIPs%20at%20Risk"
              className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-700"
            >
              View all in Action Center
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          {data.top_vips_at_risk.length === 0 ? (
            <div className="px-5 py-8 text-center">
              <p className="text-sm font-medium text-slate-800">
                No customers currently match the VIPs at Risk quadrant.
              </p>
              <p className="mt-1 text-xs text-slate-500">
                All customers above the {formatGBP(data.kpis.clv_threshold)} CLV
                threshold currently carry churn risk below 50%. Inspect{" "}
                <Link
                  href="/customers?segment=Low-Value%20at%20Risk"
                  className="font-semibold text-indigo-600 hover:underline"
                >
                  Low-Value at Risk
                </Link>{" "}
                or{" "}
                <Link
                  href="/customers?segment=Champions"
                  className="font-semibold text-indigo-600 hover:underline"
                >
                  Champions
                </Link>{" "}
                to review active cohorts.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-5 py-3">Customer ID</th>
                    <th className="px-4 py-3">Churn Risk</th>
                    <th className="px-4 py-3 text-right">Predicted CLV</th>
                    <th className="px-4 py-3 text-right">Revenue at Risk</th>
                    <th className="px-4 py-3 text-right">Recency</th>
                    <th className="px-4 py-3 text-right">Orders</th>
                    <th className="px-4 py-3">Recommended Action</th>
                    <th className="px-5 py-3 text-right">Profile</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {data.top_vips_at_risk.map((vip) => (
                    <tr key={vip.customer_id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3 font-semibold text-slate-900 tabular-nums">
                        #{vip.customer_id}
                      </td>
                      <td className="px-4 py-3 font-semibold text-red-600 tabular-nums">
                        {formatPercent(vip.churn_probability)}
                      </td>
                      <td className="px-4 py-3 text-right text-slate-800 tabular-nums">
                        {formatGBP(vip.predicted_clv)}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-slate-900 tabular-nums">
                        {formatGBP(vip.revenue_at_risk)}
                      </td>
                      <td className="px-4 py-3 text-right text-slate-600 tabular-nums">
                        {formatDays(vip.recency)}
                      </td>
                      <td className="px-4 py-3 text-right text-slate-600 tabular-nums">
                        {formatNumber(vip.frequency)}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {vip.recommended_action}
                      </td>
                      <td className="px-5 py-3 text-right">
                        <Link
                          href={`/customers/${encodeURIComponent(vip.customer_id)}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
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
      )}
    </div>
  );
}
