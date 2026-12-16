"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, RotateCcw, SlidersHorizontal } from "lucide-react";
import {
  simulateCustomer,
  type CustomerPredictionDetail,
  type CustomerRfmDetail,
  type SimulateRequest,
  type SimulateResponse,
  type SimulateState,
} from "@/lib/api";
import { formatGBP, formatPercent } from "@/lib/formatters";
import { SegmentBadge } from "@/components/SegmentBadge";

interface WhatIfSimulatorProps {
  customerId: string;
  rfm: CustomerRfmDetail;
  prediction: CustomerPredictionDetail;
}

interface SimValues {
  recency: number;
  frequency: number;
  monetary: number;
  avg_order_value: number;
  total_items: number;
  unique_products: number;
}

function initialValues(rfm: CustomerRfmDetail): SimValues {
  return {
    recency: Math.round(rfm.recency * 10) / 10,
    frequency: rfm.frequency,
    monetary: Math.round(rfm.monetary * 100) / 100,
    avg_order_value: Math.round(rfm.avg_order_value * 100) / 100,
    total_items: rfm.total_items,
    unique_products: rfm.unique_products,
  };
}

function isSameAsBaseline(values: SimValues, baseline: SimValues): boolean {
  return (
    values.recency === baseline.recency &&
    values.frequency === baseline.frequency &&
    values.monetary === baseline.monetary &&
    values.avg_order_value === baseline.avg_order_value &&
    values.total_items === baseline.total_items &&
    values.unique_products === baseline.unique_products
  );
}

function buildBaselineResult(
  customerId: string,
  rfm: CustomerRfmDetail,
  prediction: CustomerPredictionDetail
): SimulateResponse {
  const baselineState: SimulateState = {
    features: {
      Recency: rfm.recency,
      Tenure: rfm.tenure,
      Frequency: rfm.frequency,
      Monetary: rfm.monetary,
      TotalItems: rfm.total_items,
      UniqueProducts: rfm.unique_products,
      AvgOrderValue: rfm.avg_order_value,
    },
    churn_probability: prediction.churn_probability,
    predicted_clv: prediction.predicted_clv,
    revenue_at_risk: prediction.revenue_at_risk,
    segment: prediction.segment,
  };
  return {
    customer_id: customerId,
    original: baselineState,
    simulated: baselineState,
    deltas: {
      churn_probability_diff: 0,
      predicted_clv_diff: 0,
      segment_changed: false,
    },
  };
}

export function WhatIfSimulator({
  customerId,
  rfm,
  prediction,
}: WhatIfSimulatorProps) {
  const baseline = useMemo(
    () => initialValues(rfm),
    // Depend on primitive values so background SWR revalidation with identical numbers preserves edits
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      rfm.recency,
      rfm.frequency,
      rfm.monetary,
      rfm.avg_order_value,
      rfm.total_items,
      rfm.unique_products,
    ]
  );
  const baselineResult = useMemo(
    () => buildBaselineResult(customerId, rfm, prediction),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      customerId,
      rfm.recency,
      rfm.tenure,
      rfm.frequency,
      rfm.monetary,
      rfm.total_items,
      rfm.unique_products,
      rfm.avg_order_value,
      prediction.churn_probability,
      prediction.predicted_clv,
      prediction.revenue_at_risk,
      prediction.segment,
    ]
  );

  const [values, setValues] = useState<SimValues>(baseline);
  const [result, setResult] = useState<SimulateResponse | null>(baselineResult);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const bounds = useMemo(
    () => ({
      recencyMax: Math.max(365, Math.ceil(rfm.recency * 1.25)),
      frequencyMax: Math.max(100, Math.ceil(rfm.frequency * 2)),
      monetaryMax: Math.max(5000, Math.ceil(rfm.monetary * 2)),
      aovMax: Math.max(1000, Math.ceil(rfm.avg_order_value * 2)),
      itemsMax: Math.max(1000, Math.ceil(rfm.total_items * 2)),
      productsMax: Math.max(250, Math.ceil(rfm.unique_products * 2)),
    }),
    [
      rfm.recency,
      rfm.frequency,
      rfm.monetary,
      rfm.avg_order_value,
      rfm.total_items,
      rfm.unique_products,
    ]
  );

  useEffect(() => {
    setValues(baseline);
    setResult(baselineResult);
    setLoading(false);
    setError(null);
  }, [baseline, baselineResult]);

  useEffect(() => {
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }

    if (isSameAsBaseline(values, baseline)) {
      setResult(baselineResult);
      setLoading(false);
      setError(null);
      return;
    }

    const controller = new AbortController();

    debounceRef.current = setTimeout(async () => {
      setLoading(true);
      setError(null);
      try {
        const payload: SimulateRequest = {
          recency: values.recency,
          tenure: rfm.tenure,
          frequency: values.frequency,
          monetary: values.monetary,
          avg_order_value: values.avg_order_value,
          total_items: values.total_items,
          unique_products: values.unique_products,
        };
        const res = await simulateCustomer(customerId, payload, controller.signal);
        setResult(res);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        setError(
          err instanceof Error ? err.message : "Failed to run simulation."
        );
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }, 300);

    return () => {
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
      }
      controller.abort();
    };
  }, [baseline, baselineResult, customerId, rfm.tenure, values]);

  const handleChange = (key: keyof SimValues, rawVal: number, isInt: boolean) => {
    if (Number.isNaN(rawVal)) {
      return;
    }
    const minVal = key === "frequency" ? 1 : 0;
    const clamped = Math.max(minVal, isInt ? Math.round(rawVal) : rawVal);
    setValues((prev) => ({ ...prev, [key]: clamped }));
  };

  const handleReset = () => {
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }
    setValues(baseline);
    setResult(baselineResult);
    setLoading(false);
    setError(null);
  };

  const controls: Array<{
    key: keyof SimValues;
    label: string;
    min: number;
    max: number;
    step: number;
    unit?: string;
    isInt: boolean;
  }> = [
    {
      key: "recency",
      label: "Recency (Days Since Purchase)",
      min: 0,
      max: bounds.recencyMax,
      step: 1,
      unit: "days",
      isInt: false,
    },
    {
      key: "frequency",
      label: "Frequency (Total Orders)",
      min: 1,
      max: bounds.frequencyMax,
      step: 1,
      unit: "orders",
      isInt: true,
    },
    {
      key: "monetary",
      label: "Monetary (Historical Spend)",
      min: 0,
      max: bounds.monetaryMax,
      step: 10,
      unit: "£",
      isInt: false,
    },
    {
      key: "avg_order_value",
      label: "Average Order Value",
      min: 0,
      max: bounds.aovMax,
      step: 5,
      unit: "£",
      isInt: false,
    },
    {
      key: "total_items",
      label: "Total Units Purchased",
      min: 0,
      max: bounds.itemsMax,
      step: 1,
      unit: "units",
      isInt: true,
    },
    {
      key: "unique_products",
      label: "Unique Products Bought",
      min: 0,
      max: bounds.productsMax,
      step: 1,
      unit: "SKUs",
      isInt: true,
    },
  ];

  const churnDiff = result?.deltas.churn_probability_diff ?? 0;
  const clvDiff = result?.deltas.predicted_clv_diff ?? 0;

  return (
    <div className="rounded-[24px] border border-[#ECEAE4] bg-white p-6 shadow-[0_2px_12px_rgba(0,0,0,0.03)]">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F3EEFF] text-[#7C3AED]">
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-lg font-bold tracking-tight text-[#141414]">
              Interactive What-If Retention Simulator
            </h2>
            <p className="text-xs text-[#787774]">
              Adjust behavioral levers to simulate live Random Forest churn and
              XGBoost CLV impacts.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleReset}
          className="inline-flex items-center gap-1.5 self-start rounded-full border border-[#E5E3DC] bg-white px-4 py-2 text-xs font-medium text-[#141414] transition hover:bg-[#FAF9F6]"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          Reset to Actual
        </button>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Sliders */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-7">
          {controls.map((ctrl) => (
            <div
              key={ctrl.key}
              className="rounded-2xl border border-[#ECEAE4] bg-[#FAF9F6] p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor={`sim-${ctrl.key}`}
                  className="text-xs font-medium text-[#141414]"
                >
                  {ctrl.label}
                </label>
                <div className="flex items-center gap-1">
                  {ctrl.unit === "£" && (
                    <span className="text-xs font-medium text-[#787774]">£</span>
                  )}
                  <input
                    id={`sim-${ctrl.key}`}
                    type="number"
                    min={ctrl.min}
                    max={ctrl.max}
                    step={ctrl.step}
                    value={values[ctrl.key]}
                    onChange={(e) =>
                      handleChange(ctrl.key, Number(e.target.value), ctrl.isInt)
                    }
                    className="w-24 rounded-xl border border-[#E5E3DC] bg-white px-2.5 py-1 text-right text-xs font-semibold text-[#141414] tabular-nums focus:border-[#141414] focus:outline-none focus:ring-1 focus:ring-[#141414]"
                  />
                </div>
              </div>
              <input
                type="range"
                aria-label={`${ctrl.label} slider`}
                min={ctrl.min}
                max={ctrl.max}
                step={ctrl.step}
                value={Math.min(ctrl.max, values[ctrl.key])}
                onChange={(e) =>
                  handleChange(ctrl.key, Number(e.target.value), ctrl.isInt)
                }
                className="mt-3 w-full cursor-pointer accent-[#141414]"
              />
              <div className="mt-1 flex justify-between text-[10px] text-[#8C8B85] tabular-nums">
                <span>{ctrl.min}</span>
                <span>{ctrl.max}</span>
              </div>
            </div>
          ))}
        </div>

        {/* Before vs After panel — Dark Obsidian Spotlight */}
        <div className="flex flex-col justify-between rounded-[24px] bg-[#000000] p-5 text-white shadow-[0_8px_28px_rgba(0,0,0,0.12)] lg:col-span-5">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#8E8E93]">
                Before vs. After Simulation
              </span>
              {loading && (
                <span className="rounded-full bg-[#1E1E1E] px-2.5 py-0.5 text-[11px] font-medium text-[#4ADE80]">
                  Scoring…
                </span>
              )}
            </div>

            {error && (
              <div className="mt-3 rounded-2xl border border-[#7F1D1D] bg-[#2D1616] p-3 text-xs text-[#FCA5A5]">
                {error}
              </div>
            )}

            {result ? (
              <div className="mt-4 space-y-3.5">
                {/* Segment Transition */}
                <div className="rounded-2xl border border-[#262626] bg-[#1B1B1B] p-4">
                  <div className="text-[11px] font-medium uppercase tracking-wide text-[#8E8E93]">
                    Quadrant Segment
                  </div>
                  <div className="mt-2.5 flex flex-wrap items-center gap-2">
                    <SegmentBadge segment={result.original.segment} />
                    <ArrowRight
                      className="h-4 w-4 text-[#8E8E93]"
                      aria-hidden="true"
                    />
                    <SegmentBadge segment={result.simulated.segment} />
                    {result.deltas.segment_changed && (
                      <span className="ml-auto rounded-full border border-[#3F3F46] bg-[#262626] px-2.5 py-0.5 text-[11px] font-semibold text-white">
                        Segment Shifted
                      </span>
                    )}
                  </div>
                </div>

                {/* Churn Probability */}
                <div className="rounded-2xl border border-[#262626] bg-[#1B1B1B] p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-[#8E8E93]">
                      90-Day Churn Probability
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold tabular-nums ${
                        churnDiff < 0
                          ? "bg-[#163022] text-[#4ADE80]"
                          : churnDiff > 0
                          ? "bg-[#331B1B] text-[#F87171]"
                          : "bg-[#262626] text-[#A1A1AA]"
                      }`}
                    >
                      {churnDiff > 0 ? "+" : ""}
                      {(churnDiff * 100).toFixed(1)} pts
                    </span>
                  </div>
                  <div className="mt-2.5 flex items-baseline gap-2.5 tabular-nums">
                    <span className="text-sm text-[#8E8E93] line-through">
                      {formatPercent(result.original.churn_probability)}
                    </span>
                    <ArrowRight
                      className="h-3.5 w-3.5 text-[#8E8E93]"
                      aria-hidden="true"
                    />
                    <span className="text-xl font-bold tracking-tight text-white">
                      {formatPercent(result.simulated.churn_probability)}
                    </span>
                  </div>
                </div>

                {/* Predicted CLV */}
                <div className="rounded-2xl border border-[#262626] bg-[#1B1B1B] p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-[#8E8E93]">
                      Predicted 90-Day CLV
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold tabular-nums ${
                        clvDiff > 0
                          ? "bg-[#163022] text-[#4ADE80]"
                          : clvDiff < 0
                          ? "bg-[#331B1B] text-[#F87171]"
                          : "bg-[#262626] text-[#A1A1AA]"
                      }`}
                    >
                      {clvDiff > 0 ? "+" : ""}
                      {formatGBP(clvDiff)}
                    </span>
                  </div>
                  <div className="mt-2.5 flex items-baseline gap-2.5 tabular-nums">
                    <span className="text-sm text-[#8E8E93] line-through">
                      {formatGBP(result.original.predicted_clv)}
                    </span>
                    <ArrowRight
                      className="h-3.5 w-3.5 text-[#8E8E93]"
                      aria-hidden="true"
                    />
                    <span className="text-xl font-bold tracking-tight text-white">
                      {formatGBP(result.simulated.predicted_clv)}
                    </span>
                  </div>
                </div>

                {/* Revenue at Risk */}
                <div className="rounded-2xl border border-[#262626] bg-[#1B1B1B] p-4">
                  <div className="text-xs font-medium text-[#8E8E93]">
                    Weighted Revenue at Risk
                  </div>
                  <div className="mt-2 flex items-baseline gap-2.5 tabular-nums">
                    <span className="text-sm text-[#8E8E93]">
                      {formatGBP(result.original.revenue_at_risk)}
                    </span>
                    <ArrowRight
                      className="h-3.5 w-3.5 text-[#8E8E93]"
                      aria-hidden="true"
                    />
                    <span className="text-lg font-bold tracking-tight text-white">
                      {formatGBP(result.simulated.revenue_at_risk)}
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="mt-4 space-y-3 animate-pulse">
                <div className="h-16 rounded-2xl bg-[#1E1E1E]" />
                <div className="h-20 rounded-2xl bg-[#1E1E1E]" />
                <div className="h-20 rounded-2xl bg-[#1E1E1E]" />
                <div className="h-16 rounded-2xl bg-[#1E1E1E]" />
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
