"use client";

import React, { use, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  Clock,
  Layers,
  Package,
  Repeat,
  ShoppingBag,
  Sparkles,
  Wallet,
} from "lucide-react";
import {
  ApiError,
  getCached,
  getCustomer360,
  getCustomer360CacheKey,
  type Customer360Response,
} from "@/lib/api";
import {
  formatDateTime,
  formatDays,
  formatGBP,
  formatNumber,
  formatPercent,
} from "@/lib/formatters";
import { SegmentBadge } from "@/components/SegmentBadge";
import { ShapWaterfallChart } from "@/components/ShapWaterfallChart";
import { WhatIfSimulator } from "@/components/WhatIfSimulator";

const RING_RADIUS = 58;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export default function Customer360Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const resolvedParams = use(params);
  const customerId = decodeURIComponent(resolvedParams.id);
  const cacheKey = getCustomer360CacheKey(customerId, true);

  const [profile, setProfile] = useState<Customer360Response | null>(() =>
    getCached<Customer360Response>(cacheKey)
  );
  const [loading, setLoading] = useState<boolean>(
    () => getCached<Customer360Response>(cacheKey) === null
  );
  const [error, setError] = useState<{ status: number; message: string } | null>(
    null
  );

  useEffect(() => {
    const controller = new AbortController();
    const cached = getCached<Customer360Response>(cacheKey);

    if (cached !== null) {
      setProfile(cached);
      setLoading(false);
      setError(null);
    } else {
      setProfile(null);
      setLoading(true);
      setError(null);
    }

    async function load() {
      try {
        const p = await getCustomer360(customerId, controller.signal, {
          includeShap: true,
        });
        setProfile(p);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        if (err instanceof ApiError) {
          setError({ status: err.status, message: err.message });
        } else {
          setError({
            status: 0,
            message:
              err instanceof Error
                ? err.message
                : "Failed to load customer profile.",
          });
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    load();
    return () => controller.abort();
  }, [cacheKey, customerId]);

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-8 w-52 rounded-full bg-[#E8E6DF]" />
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="h-56 rounded-[24px] border border-[#ECEAE4] bg-white lg:col-span-8" />
          <div className="h-56 rounded-[24px] bg-[#000000] lg:col-span-4" />
        </div>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 xl:grid-cols-7">
          {Array.from({ length: 7 }).map((_, i) => (
            <div
              key={i}
              className="h-28 rounded-2xl border border-[#ECEAE4] bg-white"
            />
          ))}
        </div>
        <div className="h-80 rounded-[24px] border border-[#ECEAE4] bg-white" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-4">
        <Link
          href="/customers"
          className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E3DC] bg-white px-3.5 py-1.5 text-xs font-medium text-[#141414] transition hover:bg-[#FAF9F6]"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to Retention Action Center
        </Link>
        <div className="rounded-[24px] border border-[#FECACA] bg-white p-8 text-center shadow-[0_2px_12px_rgba(0,0,0,0.03)]">
          <AlertTriangle
            className="mx-auto h-10 w-10 text-[#DC2626]"
            aria-hidden="true"
          />
          <h1 className="mt-3 text-lg font-bold tracking-tight text-[#141414]">
            {error.status === 404
              ? `Customer #${customerId} Not Found`
              : "Unable to Load Customer Profile"}
          </h1>
          <p className="mt-1 text-sm text-[#787774]">{error.message}</p>
          <Link
            href="/customers"
            className="mt-5 inline-flex items-center rounded-full bg-[#141414] px-5 py-2.5 text-sm font-medium text-white transition hover:bg-[#2A2A2A]"
          >
            Return to Directory
          </Link>
        </div>
      </div>
    );
  }

  if (!profile) {
    return null;
  }

  const { rfm, prediction, history } = profile;
  const churnPct = Math.min(100, Math.max(0, prediction.churn_probability * 100));
  const isHighRisk = churnPct >= 50;
  const ringOffset = RING_CIRCUMFERENCE - (churnPct / 100) * RING_CIRCUMFERENCE;
  const ringStroke = isHighRisk ? "#F87171" : "#4ADE80";

  const rfmCards = [
    {
      label: "Recency",
      value: formatDays(rfm.recency),
      hint: "Since last order",
      icon: Clock,
      iconBg: "bg-[#EEF4FF] text-[#2563EB]",
    },
    {
      label: "Tenure",
      value: formatDays(rfm.tenure),
      hint: "Customer age",
      icon: Sparkles,
      iconBg: "bg-[#F3EEFF] text-[#7C3AED]",
    },
    {
      label: "Frequency",
      value: formatNumber(rfm.frequency),
      hint: "Valid invoices",
      icon: Repeat,
      iconBg: "bg-[#EBF8F1] text-[#16A34A]",
    },
    {
      label: "Monetary",
      value: formatGBP(rfm.monetary),
      hint: "Historical spend",
      icon: Wallet,
      iconBg: "bg-[#FEF6E7] text-[#D97706]",
    },
    {
      label: "Total Items",
      value: formatNumber(rfm.total_items),
      hint: "Units purchased",
      icon: ShoppingBag,
      iconBg: "bg-[#EEF4FF] text-[#2563EB]",
    },
    {
      label: "Unique Products",
      value: formatNumber(rfm.unique_products),
      hint: "Distinct SKUs",
      icon: Package,
      iconBg: "bg-[#F3EEFF] text-[#7C3AED]",
    },
    {
      label: "Avg Order Value",
      value: formatGBP(rfm.avg_order_value),
      hint: "Monetary / Frequency",
      icon: Layers,
      iconBg: "bg-[#EBF8F1] text-[#16A34A]",
    },
  ];

  return (
    <div className="space-y-6">
      <Link
        href="/customers"
        className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E3DC] bg-white px-3.5 py-1.5 text-xs font-medium text-[#141414] transition hover:bg-[#FAF9F6]"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        Back to Retention Action Center
      </Link>

      {/* Hero Header Card + Dark Obsidian Churn Risk Gauge */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="flex flex-col justify-between rounded-[24px] border border-[#ECEAE4] bg-white p-6 shadow-[0_2px_12px_rgba(0,0,0,0.03)] lg:col-span-8">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-[28px] font-bold tracking-tight text-[#141414] tabular-nums">
                Customer #{rfm.customer_id}
              </h1>
              <SegmentBadge segment={prediction.segment} size="md" />
            </div>
            <p className="mt-1.5 text-xs text-[#787774]">
              Last scored {formatDateTime(prediction.scored_at)}
            </p>

            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-2xl border border-[#ECEAE4] bg-[#FAF9F6] p-4">
                <div className="text-xs font-medium text-[#787774]">
                  Predicted 90d CLV
                </div>
                <div className="mt-1.5 text-2xl font-bold tracking-tight text-[#141414] tabular-nums">
                  {formatGBP(prediction.predicted_clv)}
                </div>
                <div className="mt-1 text-[11px] text-[#787774]">
                  XGBoost log-target forecast
                </div>
              </div>

              <div className="rounded-2xl border border-[#ECEAE4] bg-[#FAF9F6] p-4">
                <div className="text-xs font-medium text-[#787774]">
                  Weighted Revenue at Risk
                </div>
                <div className="mt-1.5 text-2xl font-bold tracking-tight text-[#141414] tabular-nums">
                  {formatGBP(prediction.revenue_at_risk)}
                </div>
                <div className="mt-1 text-[11px] text-[#787774]">
                  CLV × Churn Probability
                </div>
              </div>
            </div>
          </div>

          <div className="mt-5 rounded-2xl border border-[#ECEAE4] bg-[#FAF9F6] px-4 py-3.5 text-sm text-[#141414]">
            <span className="font-semibold text-[#141414]">
              Recommended Playbook:{" "}
            </span>
            <span className="text-[#575652]">
              {prediction.recommended_action}
            </span>
          </div>
        </div>

        {/* Signature Dark Obsidian Churn Risk Gauge Card */}
        <div className="flex flex-col justify-between rounded-[24px] bg-[#000000] p-6 text-white shadow-[0_8px_28px_rgba(0,0,0,0.12)] lg:col-span-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-sm font-bold tracking-tight text-white">
                90-Day Churn Risk
              </div>
              <div className="mt-0.5 text-xs text-[#8E8E93]">
                Random Forest score
              </div>
            </div>
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                isHighRisk
                  ? "bg-[#2D1C1C] text-[#F87171]"
                  : "bg-[#163022] text-[#4ADE80]"
              }`}
            >
              {isHighRisk ? "High Risk" : "Low Risk"}
            </span>
          </div>

          <div className="my-4 flex items-center justify-center">
            <div className="relative flex h-36 w-36 items-center justify-center">
              <svg
                viewBox="0 0 148 148"
                className="h-full w-full -rotate-90"
                role="img"
                aria-label={`90-day churn risk ${formatPercent(prediction.churn_probability)}`}
              >
                <circle
                  cx="74"
                  cy="74"
                  r={RING_RADIUS}
                  fill="none"
                  stroke="#262626"
                  strokeWidth="11"
                />
                <circle
                  cx="74"
                  cy="74"
                  r={RING_RADIUS}
                  fill="none"
                  stroke={ringStroke}
                  strokeWidth="11"
                  strokeLinecap="round"
                  strokeDasharray={RING_CIRCUMFERENCE}
                  strokeDashoffset={ringOffset}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-2xl font-bold tracking-tight text-white tabular-nums">
                  {formatPercent(prediction.churn_probability)}
                </span>
                <span className="mt-0.5 text-[11px] font-medium text-[#8E8E93]">
                  Churn Prob
                </span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 divide-x divide-[#262626] border-t border-[#262626] pt-3.5 text-center">
            <div className="px-2">
              <div className="text-sm font-bold text-white tabular-nums">
                {formatGBP(prediction.predicted_clv)}
              </div>
              <div className="mt-0.5 text-[11px] text-[#8E8E93]">90d CLV</div>
            </div>
            <div className="px-2">
              <div className="text-sm font-bold text-[#F87171] tabular-nums">
                {formatGBP(prediction.revenue_at_risk)}
              </div>
              <div className="mt-0.5 text-[11px] text-[#8E8E93]">At Risk</div>
            </div>
          </div>
        </div>
      </div>

      {/* 7 RFM+ Metric Cards */}
      <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-4 xl:grid-cols-7">
        {rfmCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="rounded-2xl border border-[#ECEAE4] bg-white p-4 shadow-[0_2px_12px_rgba(0,0,0,0.03)]"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-[#787774]">
                  {card.label}
                </span>
                <div
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${card.iconBg}`}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                </div>
              </div>
              <div className="mt-2.5 text-lg font-bold tracking-tight text-[#141414] tabular-nums">
                {card.value}
              </div>
              <div className="mt-0.5 text-[11px] text-[#787774]">
                {card.hint}
              </div>
            </div>
          );
        })}
      </div>

      {/* SHAP Explainability */}
      {profile.shap && <ShapWaterfallChart shap={profile.shap} />}

      {/* Interactive What-If Retention Simulator */}
      <WhatIfSimulator
        customerId={rfm.customer_id}
        rfm={rfm}
        prediction={prediction}
      />

      {/* Prediction History */}
      <div className="overflow-hidden rounded-[24px] border border-[#ECEAE4] bg-white shadow-[0_2px_12px_rgba(0,0,0,0.03)]">
        <div className="border-b border-[#F2F1EC] px-6 py-5">
          <h2 className="text-lg font-bold tracking-tight text-[#141414]">
            Scoring Audit History
          </h2>
          <p className="mt-0.5 text-xs text-[#787774]">
            Recorded snapshots from initial seed and CSV batch ingestion runs.
          </p>
        </div>
        {history.length === 0 ? (
          <div className="px-6 py-8 text-sm text-[#787774]">
            No historical snapshots recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-[#F2F1EC] text-sm">
              <thead className="bg-[#FAF9F6] text-left text-xs font-semibold uppercase tracking-wider text-[#787774]">
                <tr>
                  <th className="px-6 py-3.5">Recorded At</th>
                  <th className="px-4 py-3.5">Segment</th>
                  <th className="px-4 py-3.5 text-right">Churn Probability</th>
                  <th className="px-4 py-3.5 text-right">Predicted 90d CLV</th>
                  <th className="px-6 py-3.5">Source</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2F1EC] bg-white">
                {history.map((h) => (
                  <tr key={h.id} className="transition-colors hover:bg-[#FAF9F6]">
                    <td className="px-6 py-3.5 text-xs text-[#787774] tabular-nums">
                      {formatDateTime(h.recorded_at)}
                    </td>
                    <td className="px-4 py-3.5">
                      <SegmentBadge segment={h.segment} />
                    </td>
                    <td className="px-4 py-3.5 text-right font-semibold text-[#141414] tabular-nums">
                      {formatPercent(h.churn_probability)}
                    </td>
                    <td className="px-4 py-3.5 text-right font-semibold text-[#141414] tabular-nums">
                      {formatGBP(h.predicted_clv)}
                    </td>
                    <td className="px-6 py-3.5 font-mono text-xs text-[#787774]">
                      {h.job_id ? `Job ${h.job_id.slice(0, 8)}` : "Initial Seed"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
