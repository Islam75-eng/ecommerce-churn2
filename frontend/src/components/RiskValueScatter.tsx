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
import { SEGMENT_META, SegmentBadge } from "@/components/SegmentBadge";

interface RiskValueScatterProps {
  data: ScatterPoint[];
  clvThreshold: number;
}

interface PlottedPoint extends ScatterPoint {
  churnPct: number;
}

const SEGMENTS = [
  "VIPs at Risk",
  "Champions",
  "Low-Value at Risk",
  "Stable / Growing",
] as const;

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

  return (
    <div className="rounded-2xl border border-[#262626] bg-[#141414] p-3.5 text-xs text-white shadow-xl">
      <div className="flex items-center justify-between gap-3">
        <span className="font-semibold text-white">
          Customer #{pt.customer_id}
        </span>
        <SegmentBadge segment={pt.segment} />
      </div>
      <div className="mt-2.5 space-y-1 text-[#A1A1AA] tabular-nums">
        <div className="flex justify-between gap-4">
          <span>Churn Probability:</span>
          <span className="font-semibold text-white">
            {pt.churnPct.toFixed(1)}%
          </span>
        </div>
        <div className="flex justify-between gap-4">
          <span>Predicted 90d CLV:</span>
          <span className="font-semibold text-white">
            {formatGBP(pt.predicted_clv)}
          </span>
        </div>
      </div>
      <div className="mt-2 border-t border-[#262626] pt-1.5 text-[11px] font-medium text-[#4ADE80]">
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
    const p99Val = Math.max(clvThreshold * 2.5, sorted[p99Idx] ?? clvThreshold * 2.5);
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
      "VIPs at Risk": [],
      Champions: [],
      "Low-Value at Risk": [],
      "Stable / Growing": [],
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
    <div className="rounded-[24px] border border-[#ECEAE4] bg-white p-6 shadow-[0_2px_12px_rgba(0,0,0,0.03)]">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-lg font-bold tracking-tight text-[#141414]">
            Risk vs. Value Action Matrix
          </h2>
          <p className="mt-1 text-xs text-[#787774]">
            Stratified sample of {data.length} customers plotted by Churn
            Probability (50% cutoff) and Predicted 90d CLV (
            {formatGBP(clvThreshold)} cutoff).
          </p>
        </div>

        {needsZoomDefault && (
          <div className="flex flex-wrap items-center gap-2">
            {useZoom && hiddenOutliers > 0 && (
              <span className="rounded-full bg-[#F4F3EF] px-3 py-1 text-[11px] font-medium text-[#787774]">
                {hiddenOutliers} outlier{hiddenOutliers === 1 ? "" : "s"} &gt;{" "}
                {formatGBPCompact(p99Clv)} hidden
              </span>
            )}
            <div className="inline-flex rounded-full border border-[#E5E3DC] bg-[#F4F3EF] p-1 text-xs">
              <button
                type="button"
                onClick={() => setFullScale(false)}
                className={`rounded-full px-3.5 py-1 font-medium transition-colors ${
                  !fullScale
                    ? "bg-[#141414] text-white"
                    : "text-[#787774] hover:text-[#141414]"
                }`}
              >
                Zoom (≤P99)
              </button>
              <button
                type="button"
                onClick={() => setFullScale(true)}
                className={`rounded-full px-3.5 py-1 font-medium transition-colors ${
                  fullScale
                    ? "bg-[#141414] text-white"
                    : "text-[#787774] hover:text-[#141414]"
                }`}
              >
                Full Scale
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Legend */}
      <div className="mt-4 flex flex-wrap items-center gap-4 text-xs text-[#787774]">
        {SEGMENTS.map((seg) => (
          <div key={seg} className="flex items-center gap-1.5">
            <span
              className="h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: SEGMENT_META[seg].color }}
            />
            <span className="font-medium text-[#141414]">{seg}</span>
          </div>
        ))}
      </div>

      <div className="mt-4 h-80 w-full">
        {data.length === 0 ? (
          <div className="flex h-full items-center justify-center rounded-2xl border border-dashed border-[#D6D3C9] bg-[#FAF9F6] text-sm text-[#787774]">
            No customer prediction points available.
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%" debounce={220}>
            <ScatterChart margin={{ top: 16, right: 20, bottom: 20, left: 10 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#F0EFEA" />
              <XAxis
                type="number"
                dataKey="churnPct"
                name="Churn Probability"
                domain={[0, 100]}
                unit="%"
                tick={{ fontSize: 11, fill: "#8C8B85" }}
                axisLine={{ stroke: "#ECEAE4" }}
                tickLine={false}
                label={{
                  value: "90-Day Churn Probability (%)",
                  position: "insideBottom",
                  offset: -10,
                  style: { fontSize: 11, fill: "#8C8B85" },
                }}
              />
              <YAxis
                type="number"
                dataKey="predicted_clv"
                name="Predicted CLV"
                domain={[0, yDomainMax]}
                tickFormatter={(val: number) => formatGBPCompact(val)}
                tick={{ fontSize: 11, fill: "#8C8B85" }}
                axisLine={{ stroke: "#ECEAE4" }}
                tickLine={false}
                width={64}
              />
              <ZAxis range={[42, 42]} />
              <Tooltip
                cursor={{ strokeDasharray: "3 3", stroke: "#D6D3C9" }}
                content={<ScatterTooltip />}
              />
              <ReferenceLine
                x={50}
                stroke="#787774"
                strokeDasharray="5 4"
                label={{
                  value: "50% Risk",
                  position: "top",
                  fill: "#787774",
                  fontSize: 11,
                }}
              />
              <ReferenceLine
                y={clvThreshold}
                stroke="#141414"
                strokeDasharray="5 4"
                label={{
                  value: `CLV ${formatGBP(clvThreshold)}`,
                  position: "insideTopRight",
                  fill: "#141414",
                  fontSize: 11,
                }}
              />
              {SEGMENTS.map((seg) => (
                <Scatter
                  key={seg}
                  name={seg}
                  data={seriesBySegment[seg]}
                  fill={SEGMENT_META[seg].color}
                  fillOpacity={0.82}
                  isAnimationActive={false}
                  className="cursor-pointer"
                  onClick={(point: unknown) => {
                    const p = point as { payload?: PlottedPoint } | PlottedPoint;
                    const cid =
                      (p as { payload?: PlottedPoint })?.payload?.customer_id ??
                      (p as PlottedPoint)?.customer_id;
                    if (cid) {
                      router.push(`/customers/${encodeURIComponent(cid)}`);
                    }
                  }}
                />
              ))}
            </ScatterChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
});
