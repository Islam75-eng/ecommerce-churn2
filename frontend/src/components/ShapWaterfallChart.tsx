"use client";

import React, { useMemo } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { ShapContribution, ShapResponse } from "@/lib/api";
import { formatGBP, formatPercent } from "@/lib/formatters";

interface ShapWaterfallChartProps {
  shap: ShapResponse;
}

interface ChartRow extends ShapContribution {
  displayLabel: string;
  formattedValue: string;
}

function formatFeatureValue(feature: string, val: number): string {
  if (feature === "Monetary" || feature === "AvgOrderValue") {
    return formatGBP(val);
  }
  if (feature === "Recency" || feature === "Tenure") {
    return `${Math.round(val)} d`;
  }
  return new Intl.NumberFormat("en-GB", { maximumFractionDigits: 0 }).format(val);
}

function ShapTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: ChartRow }>;
}) {
  if (!active || !payload || payload.length === 0) {
    return null;
  }
  const item = payload[0]?.payload;
  if (!item) {
    return null;
  }
  const increases = item.shap_value > 0;
  return (
    <div className="rounded-2xl border border-[#262626] bg-[#141414] p-3.5 text-xs text-white shadow-xl">
      <div className="font-semibold text-white">{item.label}</div>
      <div className="mt-2 space-y-1 text-[#A1A1AA] tabular-nums">
        <div className="flex justify-between gap-4">
          <span>Observed Value:</span>
          <span className="font-semibold text-white">
            {item.formattedValue}
          </span>
        </div>
        <div className="flex justify-between gap-4">
          <span>SHAP Impact (log-odds):</span>
          <span
            className={`font-semibold ${
              increases
                ? "text-[#F87171]"
                : item.shap_value < 0
                ? "text-[#4ADE80]"
                : "text-[#A1A1AA]"
            }`}
          >
            {item.shap_value > 0
              ? `+${item.shap_value.toFixed(4)}`
              : item.shap_value.toFixed(4)}
          </span>
        </div>
      </div>
      <div className="mt-2 border-t border-[#262626] pt-1.5 text-[11px] text-[#8E8E93]">
        {increases
          ? "Pushes churn risk higher"
          : item.shap_value < 0
          ? "Reduces churn risk"
          : "Neutral contribution"}
      </div>
    </div>
  );
}

export const ShapWaterfallChart = React.memo(function ShapWaterfallChart({
  shap,
}: ShapWaterfallChartProps) {
  const rows: ChartRow[] = useMemo(() => {
    return shap.contributions.map((c) => {
      const formattedValue = formatFeatureValue(c.feature, c.value);
      return {
        ...c,
        formattedValue,
        displayLabel: `${c.label} (${formattedValue})`,
      };
    });
  }, [shap.contributions]);

  return (
    <div className="rounded-[24px] border border-[#ECEAE4] bg-white p-6 shadow-[0_2px_12px_rgba(0,0,0,0.03)]">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-lg font-bold tracking-tight text-[#141414]">
            SHAP Churn Risk Attribution
          </h2>
          <p className="mt-1 text-xs text-[#787774]">
            Live TreeExplainer log-odds contributions from the XGBoost SHAP
            explainer (explainer probability:{" "}
            <span className="font-semibold text-[#141414] tabular-nums">
              {formatPercent(shap.shap_probability)}
            </span>
            , base log-odds:{" "}
            <span className="font-semibold text-[#141414] tabular-nums">
              {shap.base_value.toFixed(3)}
            </span>
            ).
          </p>
        </div>
        <div className="flex items-center gap-3 text-xs">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FEF2F2] px-3 py-1 font-medium text-[#DC2626]">
            <span className="h-2 w-2 rounded-full bg-[#EF4444]" />
            Increases Risk
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#ECFDF3] px-3 py-1 font-medium text-[#15803D]">
            <span className="h-2 w-2 rounded-full bg-[#22C55E]" />
            Lowers Risk
          </span>
        </div>
      </div>

      <div className="mt-5 h-72 w-full">
        <ResponsiveContainer width="100%" height="100%" debounce={220}>
          <BarChart
            data={rows}
            layout="vertical"
            margin={{ top: 6, right: 24, bottom: 6, left: 10 }}
          >
            <CartesianGrid
              strokeDasharray="3 3"
              horizontal={false}
              stroke="#F0EFEA"
            />
            <XAxis
              type="number"
              tick={{ fontSize: 11, fill: "#8C8B85" }}
              axisLine={{ stroke: "#ECEAE4" }}
              tickLine={false}
              tickFormatter={(val: number) =>
                val > 0 ? `+${val.toFixed(2)}` : val.toFixed(2)
              }
            />
            <YAxis
              type="category"
              dataKey="displayLabel"
              width={220}
              tick={{ fontSize: 11, fill: "#141414" }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              cursor={{ fill: "#FAF9F6" }}
              content={<ShapTooltip />}
            />
            <ReferenceLine x={0} stroke="#141414" strokeWidth={1.5} />
            <Bar
              dataKey="shap_value"
              radius={[6, 6, 6, 6]}
              barSize={20}
              isAnimationActive={false}
            >
              {rows.map((entry) => (
                <Cell
                  key={entry.feature}
                  fill={
                    entry.shap_value > 0
                      ? "#EF4444"
                      : entry.shap_value < 0
                      ? "#22C55E"
                      : "#9CA3AF"
                  }
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
});
