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
  getCustomer360,
  getCustomerShap,
  type Customer360Response,
  type ShapResponse,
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

export default function Customer360Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const resolvedParams = use(params);
  const customerId = decodeURIComponent(resolvedParams.id);

  const [profile, setProfile] = useState<Customer360Response | null>(null);
  const [shapData, setShapData] = useState<ShapResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ status: number; message: string } | null>(
    null
  );

  useEffect(() => {
    const controller = new AbortController();

    async function load() {
      setLoading(true);
      setError(null);
      try {
        const [p, s] = await Promise.all([
          getCustomer360(customerId, controller.signal),
          getCustomerShap(customerId, controller.signal),
        ]);
        setProfile(p);
        setShapData(s);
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
  }, [customerId]);

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-5 w-40 rounded bg-slate-200" />
        <div className="h-44 rounded-xl border border-slate-200 bg-white" />
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-7">
          {Array.from({ length: 7 }).map((_, i) => (
            <div
              key={i}
              className="h-24 rounded-xl border border-slate-200 bg-white"
            />
          ))}
        </div>
        <div className="h-80 rounded-xl border border-slate-200 bg-white" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-4">
        <Link
          href="/customers"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Retention Action Center
        </Link>
        <div className="rounded-xl border border-red-200 bg-white p-8 text-center shadow-sm">
          <AlertTriangle
            className="mx-auto h-10 w-10 text-red-500"
            aria-hidden="true"
          />
          <h1 className="mt-3 text-lg font-semibold text-slate-900">
            {error.status === 404
              ? `Customer #${customerId} Not Found`
              : "Unable to Load Customer Profile"}
          </h1>
          <p className="mt-1 text-sm text-slate-500">{error.message}</p>
          <Link
            href="/customers"
            className="mt-4 inline-flex items-center rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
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

  const rfmCards = [
    {
      label: "Recency",
      value: formatDays(rfm.recency),
      hint: "Since last order",
      icon: Clock,
    },
    {
      label: "Tenure",
      value: formatDays(rfm.tenure),
      hint: "Customer age",
      icon: Sparkles,
    },
    {
      label: "Frequency",
      value: formatNumber(rfm.frequency),
      hint: "Valid invoices",
      icon: Repeat,
    },
    {
      label: "Monetary",
      value: formatGBP(rfm.monetary),
      hint: "Historical spend",
      icon: Wallet,
    },
    {
      label: "Total Items",
      value: formatNumber(rfm.total_items),
      hint: "Units purchased",
      icon: ShoppingBag,
    },
    {
      label: "Unique Products",
      value: formatNumber(rfm.unique_products),
      hint: "Distinct SKUs",
      icon: Package,
    },
    {
      label: "Avg Order Value",
      value: formatGBP(rfm.avg_order_value),
      hint: "Monetary / Frequency",
      icon: Layers,
    },
  ];

  return (
    <div className="space-y-6">
      <Link
        href="/customers"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Back to Retention Action Center
      </Link>

      {/* Customer Header Card */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
                Customer #{rfm.customer_id}
              </h1>
              <SegmentBadge segment={prediction.segment} size="md" />
            </div>
            <p className="mt-1.5 text-xs text-slate-500">
              Last scored {formatDateTime(prediction.scored_at)}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 lg:min-w-[460px]">
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
              <div className="text-xs font-medium text-slate-500">
                90-Day Churn Risk
              </div>
              <div className="mt-1 text-xl font-bold text-slate-900 tabular-nums">
                {formatPercent(prediction.churn_probability)}
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                <div
                  className={`h-full rounded-full ${
                    churnPct >= 50 ? "bg-red-500" : "bg-emerald-500"
                  }`}
                  style={{ width: `${churnPct}%` }}
                />
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
              <div className="text-xs font-medium text-slate-500">
                Predicted 90d CLV
              </div>
              <div className="mt-1 text-xl font-bold text-slate-900 tabular-nums">
                {formatGBP(prediction.predicted_clv)}
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                XGBoost log-target forecast
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
              <div className="text-xs font-medium text-slate-500">
                Revenue at Risk
              </div>
              <div className="mt-1 text-xl font-bold text-slate-900 tabular-nums">
                {formatGBP(prediction.revenue_at_risk)}
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                CLV × Churn Probability
              </div>
            </div>
          </div>
        </div>

        <div className="mt-5 rounded-lg border border-indigo-200 bg-indigo-50/70 px-4 py-3 text-sm text-indigo-950">
          <span className="font-semibold text-indigo-700">
            Recommended Playbook:{" "}
          </span>
          {prediction.recommended_action}
        </div>
      </div>

      {/* 7 RFM+ Metric Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-7">
        {rfmCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
            >
              <div className="flex items-center justify-between text-slate-400">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  {card.label}
                </span>
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              </div>
              <div className="mt-2 text-lg font-bold text-slate-900 tabular-nums">
                {card.value}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-500">
                {card.hint}
              </div>
            </div>
          );
        })}
      </div>

      {/* SHAP Explainability */}
      {shapData && <ShapWaterfallChart shap={shapData} />}

      {/* Interactive What-If Retention Simulator */}
      <WhatIfSimulator customerId={rfm.customer_id} rfm={rfm} />

      {/* Prediction History */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="text-base font-semibold text-slate-900">
            Scoring Audit History
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Recorded snapshots from initial seed and CSV batch ingestion runs.
          </p>
        </div>
        {history.length === 0 ? (
          <div className="px-5 py-6 text-sm text-slate-500">
            No historical snapshots recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3">Recorded At</th>
                  <th className="px-4 py-3">Segment</th>
                  <th className="px-4 py-3 text-right">Churn Probability</th>
                  <th className="px-4 py-3 text-right">Predicted 90d CLV</th>
                  <th className="px-5 py-3">Source</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {history.map((h) => (
                  <tr key={h.id}>
                    <td className="px-5 py-3 text-xs text-slate-600 tabular-nums">
                      {formatDateTime(h.recorded_at)}
                    </td>
                    <td className="px-4 py-3">
                      <SegmentBadge segment={h.segment} />
                    </td>
                    <td className="px-4 py-3 text-right font-medium text-slate-800 tabular-nums">
                      {formatPercent(h.churn_probability)}
                    </td>
                    <td className="px-4 py-3 text-right font-medium text-slate-800 tabular-nums">
                      {formatGBP(h.predicted_clv)}
                    </td>
                    <td className="px-5 py-3 text-xs text-slate-500 font-mono">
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
