"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from "recharts";
import type { ScatterPoint } from "@/lib/api";
import { formatGBP, formatGBPCompact } from "@/lib/formatters";
import { SEGMENT_META } from "@/components/SegmentBadge";

interface RiskValueScatterProps {
  data: ScatterPoint[];
  clvThreshold: number;
}

interface PlottedPoint extends ScatterPoint {
  churnPct: number;
}

const SEGMENTS = [
  "Champions",
  "Stable / Growing",
  "Low-Value at Risk",
  "VIPs at Risk",
] as const;

function ClvThresholdLabel({
  viewBox,
  value,
}: {
  viewBox?: { x?: number; y?: number };
  value: string;
}) {
  if (
    !viewBox ||
    typeof viewBox.x !== "number" ||
    typeof viewBox.y !== "number"
  ) {
    return null;
  }
  const x = viewBox.x + 8;
  const y = Math.max(14, viewBox.y - 8);
  return (
    <text
      x={x}
      y={y}
      fill="#374151"
      fontSize={11}
      fontWeight={600}
      textAnchor="start"
      paintOrder="stroke"
      stroke="#FFFFFF"
      strokeWidth={4}
      strokeLinejoin="round"
    >
      {value}
    </text>
  );
}

function ScatterTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: PlottedPoint }>;
}) {
  if (!active || !payload || payload.length === 0) {
    return null;
  }
  const pt = payload[0]?.payload;
  if (!pt) {
    return null;
  }

  const segMeta =
    SEGMENT_META[pt.segment] ?? SEGMENT_META["Stable / Growing"];

  return (
    <div className="rounded-xl border border-[#E5E7EB] bg-white/95 p-3.5 text-xs text-[#111827] shadow-xl backdrop-blur-md">
      <div className="flex items-center justify-between gap-3">
        <span className="font-semibold text-[#111827] tabular-nums">
          Customer #{pt.customer_id}
        </span>
        <span
          className={`inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${segMeta.badgeClass}`}
        >
          <span className={`h-1.5 w-1.5 rounded-full ${segMeta.dotClass}`} />
          {pt.segment}
        </span>
      </div>
      <div className="mt-2.5 space-y-1 text-[#6B7280] tabular-nums">
        <div className="flex justify-between gap-4">
          <span>Churn Probability</span>
          <span className="font-semibold text-[#111827]">
            {pt.churnPct.toFixed(1)}%
          </span>
        </div>
        <div className="flex justify-between gap-4">
          <span>Predicted 90d CLV</span>
          <span className="font-semibold text-[#111827]">
            {formatGBP(pt.predicted_clv)}
          </span>
        </div>
      </div>
      <div className="mt-2 border-t border-[#EAECF0] pt-1.5 text-[11px] font-medium text-[#059669]">
        Click dot to open Customer 360°
      </div>
    </div>
  );
}

export const RiskValueScatter = React.memo(function RiskValueScatter({
  data,
  clvThreshold,
}: RiskValueScatterProps) {
  const router = useRouter();

  const { maxClv, p99Clv, needsZoomDefault } = useMemo(() => {
    if (data.length === 0) {
      return { maxClv: 1000, p99Clv: 1000, needsZoomDefault: false };
    }
    const sorted = [...data].map((d) => d.predicted_clv).sort((a, b) => a - b);
    const maxVal = sorted[sorted.length - 1] ?? 1000;
    const p99Idx = Math.min(sorted.length - 1, Math.floor(sorted.length * 0.985));
    const p99Val = Math.max(
      clvThreshold * 2.5,
      sorted[p99Idx] ?? clvThreshold * 2.5
    );
    return {
      maxClv: maxVal,
      p99Clv: p99Val,
      needsZoomDefault: maxVal > clvThreshold * 15,
    };
  }, [data, clvThreshold]);

  const [fullScale, setFullScale] = useState(false);
  const useZoom = needsZoomDefault && !fullScale;

  const { seriesBySegment, hiddenOutliers } = useMemo(() => {
    const yCeiling = useZoom ? p99Clv : maxClv * 1.05;
    let outliers = 0;

    const grouped: Record<string, PlottedPoint[]> = {
      Champions: [],
      "Stable / Growing": [],
      "Low-Value at Risk": [],
      "VIPs at Risk": [],
    };

    for (const pt of data) {
      if (useZoom && pt.predicted_clv > yCeiling) {
        outliers += 1;
        continue;
      }
      const bucket = grouped[pt.segment] ?? grouped["Stable / Growing"];
      bucket.push({
        ...pt,
        churnPct: Number((pt.churn_probability * 100).toFixed(2)),
      });
    }

    return { seriesBySegment: grouped, hiddenOutliers: outliers };
  }, [data, maxClv, p99Clv, useZoom]);

  const yDomainMax = useZoom
    ? Math.ceil(p99Clv * 1.08)
    : Math.max(clvThreshold * 1.4, Math.ceil(maxClv * 1.08));

  return (
    <div className="rounded-2xl border border-[#E5E7EB] bg-white p-6 shadow-[0_1px_3px_rgba(16,24,40,0.04),0_4px_12px_rgba(16,24,40,0.02)]">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-base font-semibold tracking-tight text-[#111827]">
            Risk vs. Value Action Matrix
          </h2>
          <p className="mt-1 text-xs text-[#6B7280] tabular-nums">
            Stratified sample of {data.length} customers plotted by Churn
            Probability (50% cutoff) and Predicted 90d CLV (
            {formatGBP(clvThreshold)} cutoff).
          </p>
        </div>

        <div className="flex flex-col items-start gap-2 sm:items-end">
          {needsZoomDefault && (
            <div className="flex flex-wrap items-center gap-2">
              {useZoom && hiddenOutliers > 0 && (
                <span className="rounded-md border border-[#E5E7EB] bg-[#F8F9FB] px-2.5 py-1 text-[11px] font-medium text-[#4B5563] tabular-nums">
                  {hiddenOutliers} outlier{hiddenOutliers === 1 ? "" : "s"} &gt;{" "}
                  {formatGBPCompact(p99Clv)} hidden
                </span>
              )}
              <div className="inline-flex rounded-lg border border-[#E5E7EB] bg-[#F8F9FB] p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setFullScale(false)}
                  className={`rounded-md px-3 py-1 font-medium transition-colors ${
                    !fullScale
                      ? "bg-white text-[#111827] shadow-sm"
                      : "text-[#6B7280] hover:text-[#111827]"
                  }`}
                >
                  Zoom (≤P99)
                </button>
                <button
                  type="button"
                  onClick={() => setFullScale(true)}
                  className={`rounded-md px-3 py-1 font-medium transition-colors ${
                    fullScale
                      ? "bg-white text-[#111827] shadow-sm"
                      : "text-[#6B7280] hover:text-[#111827]"
                  }`}
                >
                  Full Scale
                </button>
              </div>
            </div>
          )}

          {/* Refined Light Pill Legend */}
          <div className="flex flex-wrap items-center gap-2">
            {SEGMENTS.map((seg) => {
              const meta = SEGMENT_META[seg];
              return (
                <div
                  key={seg}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#E5E7EB] bg-[#F8F9FB] px-2.5 py-1 text-xs text-[#374151]"
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`}
                  />
                  <span>{seg}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div className="relative mt-5 h-[340px] w-full">
        {data.length === 0 ? (
          <div className="flex h-full items-center justify-center rounded-xl border border-dashed border-[#D1D5DB] bg-[#F8F9FB] text-sm text-[#6B7280]">
            No customer prediction points available.
          </div>
        ) : (
          <>
            {/* Subtle corner quadrant annotations */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-[78px] bottom-[56px] top-[26px] z-10 hidden sm:block"
            >
              <span className="absolute left-2 top-1 text-[11px] font-medium text-[#6B7280]/80">
                High Value, Low Risk (Champions)
              </span>
              <span className="absolute right-2 top-1 text-right text-[11px] font-medium text-[#6B7280]/80">
                High Value, High Risk (VIPs at Risk)
              </span>
              <span className="absolute bottom-2 left-2 text-[11px] font-medium text-[#6B7280]/80">
                Low Value, Low Risk (Stable)
              </span>
              <span className="absolute bottom-2 right-2 text-right text-[11px] font-medium text-[#6B7280]/80">
                Low Value, High Risk (At Risk)
              </span>
            </div>

            <ResponsiveContainer width="100%" height="100%" debounce={220}>
              <ScatterChart
                margin={{ top: 20, right: 24, bottom: 26, left: 10 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#EAECF0" />
                <XAxis
                  type="number"
                  dataKey="churnPct"
                  name="Churn Probability"
                  domain={[0, 100]}
                  unit="%"
                  tick={{ fontSize: 11, fill: "#6B7280" }}
                  axisLine={{ stroke: "#E5E7EB" }}
                  tickLine={false}
                  label={{
                    value: "Churn Probability (0% to 100%)",
                    position: "insideBottom",
                    offset: -12,
                    style: { fontSize: 11, fill: "#6B7280" },
                  }}
                />
                <YAxis
                  type="number"
                  dataKey="predicted_clv"
                  name="Predicted CLV"
                  domain={[0, yDomainMax]}
                  tickFormatter={(val: number) => formatGBPCompact(val)}
                  tick={{ fontSize: 11, fill: "#6B7280" }}
                  axisLine={{ stroke: "#E5E7EB" }}
                  tickLine={false}
                  width={64}
                />
                <ZAxis range={[42, 42]} />
                <Tooltip
                  cursor={{ strokeDasharray: "3 3", stroke: "#9CA3AF" }}
                  content={<ScatterTooltip />}
                />
                <ReferenceLine
                  x={50}
                  stroke="#9CA3AF"
                  strokeDasharray="4 4"
                  label={{
                    value: "50% Risk",
                    position: "top",
                    fill: "#4B5563",
                    fontSize: 11,
                  }}
                />
                <ReferenceLine
                  y={clvThreshold}
                  stroke="#94A3B8"
                  strokeDasharray="4 4"
                  label={(props: { viewBox?: { x?: number; y?: number } }) => (
                    <ClvThresholdLabel
                      viewBox={props.viewBox}
                      value={`CLV ${formatGBP(clvThreshold)}`}
                    />
                  )}
                />
                {SEGMENTS.map((seg) => (
                  <Scatter
                    key={seg}
                    name={seg}
                    data={seriesBySegment[seg]}
                    fill={SEGMENT_META[seg].color}
                    fillOpacity={0.85}
                    isAnimationActive={false}
                    className="cursor-pointer"
                    onClick={(point: unknown) => {
                      const p = point as
                        | { payload?: PlottedPoint }
                        | PlottedPoint;
                      const cid =
                        (p as { payload?: PlottedPoint })?.payload
                          ?.customer_id ?? (p as PlottedPoint)?.customer_id;
                      if (cid) {
                        router.push(`/customers/${encodeURIComponent(cid)}`);
                      }
                    }}
                  />
                ))}
              </ScatterChart>
            </ResponsiveContainer>
          </>
        )}
      </div>
    </div>
  );
});
