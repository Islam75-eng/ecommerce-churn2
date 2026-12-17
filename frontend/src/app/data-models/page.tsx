"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  FileSpreadsheet,
  Loader2,
  RefreshCw,
  UploadCloud,
  XCircle,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  getCached,
  getJobs,
  getModelMetrics,
  JOBS_CACHE_KEY,
  MODEL_METRICS_CACHE_KEY,
  uploadInvoicesCsv,
  type ModelMetricsResponse,
  type UploadJobResponse,
} from "@/lib/api";
import { formatDateTime, formatGBP, formatNumber } from "@/lib/formatters";

type ChurnMetricKey =
  | "Test ROC-AUC"
  | "F1-Score"
  | "Precision"
  | "Recall"
  | "Accuracy";

const CHURN_METRIC_OPTIONS: ReadonlyArray<{
  key: ChurnMetricKey;
  label: string;
}> = [
  { key: "Test ROC-AUC", label: "ROC-AUC" },
  { key: "F1-Score", label: "F1-Score" },
  { key: "Precision", label: "Precision" },
  { key: "Recall", label: "Recall" },
  { key: "Accuracy", label: "Accuracy" },
];

function JobStatusBadge({ status }: { status: string }) {
  const styles: Record<string, { pill: string; dot: string }> = {
    completed: {
      pill: "bg-[#ECFDF3] text-[#15803D]",
      dot: "bg-[#22C55E]",
    },
    processing: {
      pill: "bg-[#EFF6FF] text-[#1D4ED8]",
      dot: "bg-[#3B82F6]",
    },
    pending: {
      pill: "bg-[#FFFBEB] text-[#B45309]",
      dot: "bg-[#F59E0B]",
    },
    failed: {
      pill: "bg-[#FEF2F2] text-[#DC2626]",
      dot: "bg-[#EF4444]",
    },
  };
  const badge = styles[status] ?? {
    pill: "bg-[#F4F3EF] text-[#575652]",
    dot: "bg-[#787774]",
  };
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold capitalize ${badge.pill}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${badge.dot}`} />
      {status}
    </span>
  );
}

export default function DataModelsPage() {
  const [jobs, setJobs] = useState<UploadJobResponse[]>(
    () => getCached<UploadJobResponse[]>(JOBS_CACHE_KEY) ?? []
  );
  const [metrics, setMetrics] = useState<ModelMetricsResponse | null>(() =>
    getCached<ModelMetricsResponse>(MODEL_METRICS_CACHE_KEY)
  );
  const [loading, setLoading] = useState<boolean>(
    () =>
      getCached<UploadJobResponse[]>(JOBS_CACHE_KEY) === null ||
      getCached<ModelMetricsResponse>(MODEL_METRICS_CACHE_KEY) === null
  );
  const [error, setError] = useState<string | null>(null);

  const [dragActive, setDragActive] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadSuccess, setUploadSuccess] = useState<UploadJobResponse | null>(
    null
  );
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedMetric, setSelectedMetric] =
    useState<ChurnMetricKey>("Test ROC-AUC");
  const [chartOrientation, setChartOrientation] = useState<
    "horizontal" | "vertical"
  >("horizontal");

  const loadAll = useCallback(
    async (signal?: AbortSignal, options?: { silent?: boolean }) => {
      if (!options?.silent) {
        setLoading(true);
      }
      setError(null);
      try {
        const [jobsRes, metricsRes] = await Promise.all([
          getJobs(signal),
          getModelMetrics(signal),
        ]);
        setJobs(jobsRes);
        setMetrics(metricsRes);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        setError(
          err instanceof Error
            ? err.message
            : "Failed to load sync jobs and model benchmarks."
        );
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    []
  );

  const refreshJobsOnly = useCallback(async () => {
    try {
      const jobsRes = await getJobs();
      setJobs(jobsRes);
    } catch {
      // keep current state on silent poll
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const hasCached =
      getCached<UploadJobResponse[]>(JOBS_CACHE_KEY) !== null &&
      getCached<ModelMetricsResponse>(MODEL_METRICS_CACHE_KEY) !== null;
    loadAll(controller.signal, { silent: hasCached });
    return () => controller.abort();
  }, [loadAll]);

  // Auto-poll jobs while any job is pending or processing
  useEffect(() => {
    const hasActive = jobs.some(
      (j) => j.status === "pending" || j.status === "processing"
    );
    if (!hasActive) {
      return;
    }
    const interval = setInterval(refreshJobsOnly, 3000);
    return () => clearInterval(interval);
  }, [jobs, refreshJobsOnly]);

  const handleFile = async (file: File | undefined | null) => {
    if (!file) {
      return;
    }
    if (!file.name.toLowerCase().endsWith(".csv")) {
      setUploadError("Please select a valid .csv transaction file.");
      setUploadSuccess(null);
      return;
    }
    setUploading(true);
    setUploadError(null);
    setUploadSuccess(null);
    try {
      const job = await uploadInvoicesCsv(file);
      setUploadSuccess(job);
      await refreshJobsOnly();
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : "CSV batch upload failed."
      );
      await refreshJobsOnly();
    } finally {
      setUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  const chartData = useMemo(() => {
    if (!metrics) {
      return [];
    }
    return metrics.churn_comparison.map((row) => {
      const isProduction = row.Model === metrics.best_churn_model;
      const isBaseline = row.Model.toLowerCase().includes("baseline");
      const barColor = isProduction
        ? "#141414"
        : isBaseline
        ? "#D6D3C9"
        : "#9CA3AF";
      return {
        Model: row.Model,
        isProduction,
        isBaseline,
        barColor,
        "Test ROC-AUC": Number((row["Test ROC-AUC"] * 100).toFixed(2)),
        Accuracy: Number((row.Accuracy * 100).toFixed(2)),
        Precision: Number((row.Precision * 100).toFixed(2)),
        Recall: Number((row.Recall * 100).toFixed(2)),
        "F1-Score": Number((row["F1-Score"] * 100).toFixed(2)),
      };
    });
  }, [metrics]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-[28px] font-bold tracking-tight text-[#141414]">
            Data Sync &amp; Model Benchmarks
          </h1>
          <p className="mt-1 text-sm text-[#787774]">
            Upload raw transaction CSVs for batch RFM+ scoring and inspect
            production ML evaluation metrics.
          </p>
        </div>
        <button
          type="button"
          onClick={() => loadAll()}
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

      {error && (
        <div className="flex items-center justify-between rounded-[24px] border border-[#FECACA] bg-[#FEF2F2] p-4 text-sm text-[#991B1B]">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-[#DC2626]" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => loadAll()}
            className="rounded-full bg-[#DC2626] px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-[#B91C1C]"
          >
            Retry
          </button>
        </div>
      )}

      {/* CSV Upload Zone + Job History */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-[24px] border border-[#ECEAE4] bg-white p-6 shadow-[0_2px_12px_rgba(0,0,0,0.03)] lg:col-span-5">
          <h2 className="text-lg font-bold tracking-tight text-[#141414]">
            Batch Invoice CSV Ingestion
          </h2>
          <p className="mt-1 text-xs text-[#787774]">
            Automatically cleans cancelled invoices, administrative codes, and
            outliers, computes RFM+ features, and updates PostgreSQL predictions.
          </p>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              handleFile(e.dataTransfer.files?.[0]);
            }}
            className={`mt-5 flex flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-9 text-center transition-colors ${
              dragActive
                ? "border-[#141414] bg-[#F4F3EF]"
                : "border-[#D6D3C9] bg-[#FAF9F6] hover:border-[#141414]"
            }`}
          >
            {uploading ? (
              <>
                <Loader2 className="h-9 w-9 animate-spin text-[#141414]" />
                <p className="mt-3 text-sm font-semibold text-[#141414]">
                  Cleaning &amp; Scoring Transactions…
                </p>
                <p className="mt-1 text-xs text-[#787774]">
                  Running batch Churn + CLV inference and upserting to Supabase.
                </p>
              </>
            ) : (
              <>
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EEF4FF] text-[#2563EB]">
                  <UploadCloud className="h-6 w-6" aria-hidden="true" />
                </div>
                <p className="mt-3.5 text-sm font-semibold text-[#141414]">
                  Drop an invoice CSV here, or select a file
                </p>
                <p className="mt-1 text-xs text-[#787774]">
                  Supports UTF-8 and ISO-8859-1 up to 150 MB
                </p>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv,text/csv"
                  className="hidden"
                  onChange={(e) => handleFile(e.target.files?.[0])}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="mt-5 inline-flex items-center gap-2 rounded-full bg-[#141414] px-5 py-2.5 text-xs font-medium text-white shadow-sm transition hover:bg-[#2A2A2A]"
                >
                  <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
                  Choose CSV File
                </button>
              </>
            )}
          </div>

          <div className="mt-4 rounded-2xl border border-[#ECEAE4] bg-[#FAF9F6] p-3.5 text-xs text-[#787774]">
            <span className="font-semibold text-[#141414]">
              Expected Schema:{" "}
            </span>
            <code className="font-mono text-[11px] text-[#575652]">
              Invoice, StockCode, Quantity, InvoiceDate, Price, Customer ID
            </code>
          </div>

          {uploadSuccess && (
            <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-[#BBF7D0] bg-[#ECFDF3] p-3.5 text-xs text-[#15803D]">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#16A34A]" />
              <div>
                <div className="font-semibold">
                  Batch Complete: {uploadSuccess.filename}
                </div>
                <div className="mt-0.5 tabular-nums">
                  {formatNumber(uploadSuccess.raw_rows)} raw →{" "}
                  {formatNumber(uploadSuccess.cleaned_rows)} cleaned rows ·{" "}
                  {formatNumber(uploadSuccess.customers_scored)} customers scored
                </div>
              </div>
            </div>
          )}

          {uploadError && (
            <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-[#FECACA] bg-[#FEF2F2] p-3.5 text-xs text-[#DC2626]">
              <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#DC2626]" />
              <div>
                <div className="font-semibold">Upload Failed</div>
                <div className="mt-0.5">{uploadError}</div>
              </div>
            </div>
          )}
        </div>

        {/* Batch Job History Table */}
        <div className="overflow-hidden rounded-[24px] border border-[#ECEAE4] bg-white shadow-[0_2px_12px_rgba(0,0,0,0.03)] lg:col-span-7">
          <div className="flex items-center justify-between border-b border-[#F2F1EC] px-6 py-5">
            <div>
              <h2 className="text-lg font-bold tracking-tight text-[#141414]">
                Batch Job History
              </h2>
              <p className="mt-0.5 text-xs text-[#787774]">
                20 most recent CSV ingestion runs recorded in PostgreSQL.
              </p>
            </div>
            <button
              type="button"
              onClick={refreshJobsOnly}
              className="rounded-full border border-[#E5E3DC] bg-white px-3.5 py-1.5 text-xs font-medium text-[#141414] transition hover:bg-[#FAF9F6]"
            >
              Sync Jobs
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-[#F2F1EC] text-sm">
              <thead className="bg-[#FAF9F6] text-left text-xs font-semibold uppercase tracking-wider text-[#787774]">
                <tr>
                  <th className="px-6 py-3.5">Filename</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-4 py-3.5 text-right">Raw → Cleaned</th>
                  <th className="px-4 py-3.5 text-right">Scored</th>
                  <th className="px-6 py-3.5">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2F1EC] bg-white">
                {jobs.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-6 py-12 text-center text-xs text-[#787774]"
                    >
                      No batch CSV upload jobs recorded yet. Database is
                      currently populated from the initial 5,249-customer seed.
                    </td>
                  </tr>
                ) : (
                  jobs.map((job) => (
                    <tr
                      key={job.id}
                      className="transition-colors hover:bg-[#FAF9F6]"
                    >
                      <td className="px-6 py-3.5">
                        <div className="font-semibold text-[#141414]">
                          {job.filename}
                        </div>
                        {job.error_message && (
                          <div className="mt-0.5 max-w-xs truncate text-[11px] text-[#DC2626]">
                            {job.error_message}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        <JobStatusBadge status={job.status} />
                      </td>
                      <td className="px-4 py-3.5 text-right text-xs text-[#787774] tabular-nums">
                        {formatNumber(job.raw_rows)} →{" "}
                        {formatNumber(job.cleaned_rows)}
                      </td>
                      <td className="px-4 py-3.5 text-right font-semibold text-[#141414] tabular-nums">
                        {formatNumber(job.customers_scored)}
                      </td>
                      <td className="px-6 py-3.5 text-xs text-[#787774] tabular-nums">
                        {formatDateTime(job.completed_at ?? job.created_at)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Model Evaluation Benchmarks */}
      {metrics && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Metric Switcher Churn Comparison Card */}
            <div className="flex flex-col justify-between rounded-[24px] border border-[#ECEAE4] bg-white p-6 shadow-[0_2px_12px_rgba(0,0,0,0.03)] lg:col-span-8">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-bold tracking-tight text-[#141414]">
                      Churn Classification Model Comparison
                    </h2>
                    <p className="mt-0.5 text-xs text-[#787774]">
                      Held-out evaluation metrics (%) from{" "}
                      <code className="font-mono text-[11px]">metrics.json</code>
                    </p>
                  </div>
                  <span className="rounded-full bg-[#141414] px-3.5 py-1 text-xs font-semibold text-white">
                    Production: {metrics.best_churn_model}
                  </span>
                </div>

                {/* Metric Switcher + Orientation Toggle */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                  <div
                    role="tablist"
                    aria-label="Select churn evaluation metric"
                    className="flex flex-wrap items-center gap-1 rounded-xl bg-[#F4F3EF] p-1"
                  >
                    {CHURN_METRIC_OPTIONS.map((opt) => {
                      const active = selectedMetric === opt.key;
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => setSelectedMetric(opt.key)}
                          className={`rounded-lg px-2.5 py-1 text-xs transition-colors ${
                            active
                              ? "bg-white font-semibold text-[#141414] shadow-sm"
                              : "font-medium text-[#787774] hover:text-[#141414]"
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>

                  <div
                    role="group"
                    aria-label="Chart orientation"
                    className="flex items-center gap-1 rounded-xl bg-[#F4F3EF] p-1"
                  >
                    {(["horizontal", "vertical"] as const).map((mode) => {
                      const active = chartOrientation === mode;
                      return (
                        <button
                          key={mode}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setChartOrientation(mode)}
                          className={`rounded-lg px-2.5 py-1 text-xs capitalize transition-colors ${
                            active
                              ? "bg-white font-semibold text-[#141414] shadow-sm"
                              : "font-medium text-[#787774] hover:text-[#141414]"
                          }`}
                        >
                          {mode}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {chartOrientation === "horizontal" ? (
                  <div className="mt-5 space-y-3">
                    {chartData.map((row) => {
                      const value = row[selectedMetric];
                      return (
                        <div
                          key={row.Model}
                          className="grid grid-cols-12 items-center gap-3 rounded-xl px-2 py-2 transition-colors hover:bg-[#FAF9F6]"
                        >
                          <div className="col-span-5 flex min-w-0 items-center gap-2 sm:col-span-4">
                            <span
                              className={`truncate text-sm ${
                                row.isBaseline
                                  ? "font-medium text-[#787774]"
                                  : "font-semibold text-[#141414]"
                              }`}
                            >
                              {row.Model}
                            </span>
                            {row.isProduction && (
                              <span className="shrink-0 rounded-full bg-[#ECFDF3] px-2 py-0.5 text-[11px] font-semibold text-[#15803D]">
                                Prod
                              </span>
                            )}
                            {row.isBaseline && (
                              <span className="shrink-0 rounded-full bg-[#F4F3EF] px-2 py-0.5 text-[11px] font-medium text-[#787774]">
                                Baseline
                              </span>
                            )}
                          </div>

                          <div className="col-span-5 sm:col-span-6">
                            <div className="h-3.5 w-full overflow-hidden rounded-full bg-[#F4F3EF]">
                              <div
                                className="h-full rounded-full transition-all duration-300"
                                style={{
                                  width: `${Math.max(0, Math.min(100, value))}%`,
                                  backgroundColor: row.barColor,
                                }}
                              />
                            </div>
                          </div>

                          <div
                            className={`col-span-2 text-right text-sm font-semibold tabular-nums ${
                              row.isProduction
                                ? "text-[#141414]"
                                : "text-[#575652]"
                            }`}
                          >
                            {value.toFixed(2)}%
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="mt-4 h-60 w-full">
                    <ResponsiveContainer
                      width="100%"
                      height="100%"
                      debounce={220}
                    >
                      <BarChart
                        data={chartData}
                        margin={{ top: 22, right: 16, bottom: 4, left: 0 }}
                      >
                        <CartesianGrid
                          vertical={false}
                          strokeDasharray="3 3"
                          stroke="#F0EFEA"
                        />
                        <XAxis
                          dataKey="Model"
                          tick={{ fontSize: 12, fill: "#575652" }}
                          axisLine={{ stroke: "#ECEAE4" }}
                          tickLine={false}
                        />
                        <YAxis
                          domain={[0, 100]}
                          unit="%"
                          tick={{ fontSize: 12, fill: "#8C8B85" }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <Tooltip
                          cursor={{ fill: "#FAF9F6" }}
                          contentStyle={{
                            backgroundColor: "#141414",
                            borderColor: "#262626",
                            borderRadius: "16px",
                            color: "#FFFFFF",
                            fontSize: "12px",
                          }}
                          itemStyle={{ color: "#FFFFFF" }}
                          labelStyle={{ color: "#A1A1AA", fontWeight: 600 }}
                          formatter={(value: unknown) =>
                            `${Number(value).toFixed(2)}%`
                          }
                        />
                        <Bar
                          dataKey={selectedMetric}
                          radius={[8, 8, 0, 0]}
                          maxBarSize={56}
                          isAnimationActive={false}
                        >
                          {chartData.map((entry) => (
                            <Cell key={entry.Model} fill={entry.barColor} />
                          ))}
                          <LabelList
                            dataKey={selectedMetric}
                            position="top"
                            formatter={(value: unknown) =>
                              `${Number(value).toFixed(1)}%`
                            }
                            style={{
                              fill: "#141414",
                              fontSize: 12,
                              fontWeight: 600,
                            }}
                          />
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>

              {/* Legend Footer */}
              <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[#F2F1EC] pt-3.5 text-xs text-[#787774]">
                <div className="flex flex-wrap items-center gap-4">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-sm bg-[#141414]" />
                    Production
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-sm bg-[#9CA3AF]" />
                    Candidate
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-sm bg-[#D6D3C9]" />
                    Baseline
                  </span>
                </div>
                <span className="tabular-nums">{selectedMetric} (0–100%)</span>
              </div>
            </div>

            {/* Signature Dark Obsidian CLV Regression Card */}
            <div className="flex flex-col justify-between rounded-[24px] bg-[#000000] p-6 text-white shadow-[0_8px_28px_rgba(0,0,0,0.12)] lg:col-span-4">
              <div>
                <h2 className="text-lg font-bold tracking-tight text-white">
                  CLV Regression Benchmarks
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[#8E8E93]">
                  TransformedTargetRegressor (XGBRegressor with log1p/expm1)
                  90-day spend forecast accuracy.
                </p>

                <div className="mt-5 space-y-3">
                  <div className="flex items-center justify-between rounded-2xl border border-[#262626] bg-[#1B1B1B] px-4 py-3.5">
                    <div>
                      <div className="text-xs font-medium text-[#E5E5E5]">
                        Mean Absolute Error (MAE)
                      </div>
                      <div className="text-[11px] text-[#8E8E93]">
                        Average 90d spend error
                      </div>
                    </div>
                    <div className="text-lg font-bold tracking-tight text-white tabular-nums">
                      {formatGBP(metrics.clv_metrics.MAE)}
                    </div>
                  </div>

                  <div className="flex items-center justify-between rounded-2xl border border-[#262626] bg-[#1B1B1B] px-4 py-3.5">
                    <div>
                      <div className="text-xs font-medium text-[#E5E5E5]">
                        Root Mean Squared Error (RMSE)
                      </div>
                      <div className="text-[11px] text-[#8E8E93]">
                        Sensitive to whale variance
                      </div>
                    </div>
                    <div className="text-lg font-bold tracking-tight text-white tabular-nums">
                      {formatGBP(metrics.clv_metrics.RMSE)}
                    </div>
                  </div>

                  <div className="flex items-center justify-between rounded-2xl border border-[#262626] bg-[#1B1B1B] px-4 py-3.5">
                    <div>
                      <div className="text-xs font-medium text-[#E5E5E5]">
                        R² Coefficient
                      </div>
                      <div className="text-[11px] text-[#8E8E93]">
                        Explained variance ratio
                      </div>
                    </div>
                    <div className="text-lg font-bold tracking-tight text-[#4ADE80] tabular-nums">
                      {metrics.clv_metrics.R2.toFixed(4)}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Detailed Churn Comparison Table */}
          <div className="overflow-hidden rounded-[24px] border border-[#ECEAE4] bg-white shadow-[0_2px_12px_rgba(0,0,0,0.03)]">
            <div className="border-b border-[#F2F1EC] px-6 py-5">
              <h2 className="text-lg font-bold tracking-tight text-[#141414]">
                Full Churn Model Evaluation Table
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-[#F2F1EC] text-sm">
                <thead className="bg-[#FAF9F6] text-left text-xs font-semibold uppercase tracking-wider text-[#787774]">
                  <tr>
                    <th className="px-6 py-3.5">Model</th>
                    <th className="px-4 py-3.5 text-right">CV ROC-AUC</th>
                    <th className="px-4 py-3.5 text-right">Train ROC-AUC</th>
                    <th className="px-4 py-3.5 text-right">Test ROC-AUC</th>
                    <th className="px-4 py-3.5 text-right">Accuracy</th>
                    <th className="px-4 py-3.5 text-right">Precision</th>
                    <th className="px-4 py-3.5 text-right">Recall</th>
                    <th className="px-6 py-3.5 text-right">F1-Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F2F1EC] bg-white tabular-nums">
                  {metrics.churn_comparison.map((row) => {
                    const isProd = row.Model === metrics.best_churn_model;
                    const isShap = row.Model === "XGBoost";
                    return (
                      <tr
                        key={row.Model}
                        className="transition-colors hover:bg-[#FAF9F6]"
                      >
                        <td className="px-6 py-3.5 font-semibold text-[#141414]">
                          <div className="flex items-center gap-2">
                            <span>{row.Model}</span>
                            {isProd && (
                              <span className="rounded-full bg-[#141414] px-2.5 py-0.5 text-[11px] font-semibold text-white">
                                Production
                              </span>
                            )}
                            {isShap && (
                              <span className="rounded-full bg-[#ECFDF3] px-2.5 py-0.5 text-[11px] font-semibold text-[#15803D]">
                                SHAP
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-right text-[#787774]">
                          {(row["CV ROC-AUC"] * 100).toFixed(2)}%
                        </td>
                        <td className="px-4 py-3.5 text-right text-[#787774]">
                          {(row["Train ROC-AUC"] * 100).toFixed(2)}%
                        </td>
                        <td className="px-4 py-3.5 text-right font-semibold text-[#141414]">
                          {(row["Test ROC-AUC"] * 100).toFixed(2)}%
                        </td>
                        <td className="px-4 py-3.5 text-right text-[#787774]">
                          {(row.Accuracy * 100).toFixed(2)}%
                        </td>
                        <td className="px-4 py-3.5 text-right text-[#787774]">
                          {(row.Precision * 100).toFixed(2)}%
                        </td>
                        <td className="px-4 py-3.5 text-right text-[#787774]">
                          {(row.Recall * 100).toFixed(2)}%
                        </td>
                        <td className="px-6 py-3.5 text-right text-[#787774]">
                          {(row["F1-Score"] * 100).toFixed(2)}%
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
