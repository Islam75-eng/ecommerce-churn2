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
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  getJobs,
  getModelMetrics,
  uploadInvoicesCsv,
  type ModelMetricsResponse,
  type UploadJobResponse,
} from "@/lib/api";
import { formatDateTime, formatGBP, formatNumber } from "@/lib/formatters";

function JobStatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    completed:
      "bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200",
    processing: "bg-indigo-50 text-indigo-700 ring-1 ring-inset ring-indigo-200",
    pending: "bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-200",
    failed: "bg-red-50 text-red-700 ring-1 ring-inset ring-red-200",
  };
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${
        styles[status] ?? "bg-slate-100 text-slate-700"
      }`}
    >
      {status}
    </span>
  );
}

export default function DataModelsPage() {
  const [jobs, setJobs] = useState<UploadJobResponse[]>([]);
  const [metrics, setMetrics] = useState<ModelMetricsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [dragActive, setDragActive] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadSuccess, setUploadSuccess] = useState<UploadJobResponse | null>(
    null
  );
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadAll = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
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
  }, []);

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
    loadAll(controller.signal);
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
    return metrics.churn_comparison.map((row) => ({
      Model: row.Model,
      "Test ROC-AUC": Number((row["Test ROC-AUC"] * 100).toFixed(2)),
      Accuracy: Number((row.Accuracy * 100).toFixed(2)),
      Precision: Number((row.Precision * 100).toFixed(2)),
      Recall: Number((row.Recall * 100).toFixed(2)),
      "F1-Score": Number((row["F1-Score"] * 100).toFixed(2)),
    }));
  }, [metrics]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Data Sync &amp; Model Benchmarks
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Upload raw transaction CSVs for batch RFM+ scoring and inspect
            production ML evaluation metrics.
          </p>
        </div>
        <button
          type="button"
          onClick={() => loadAll()}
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

      {error && (
        <div className="flex items-center justify-between rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-red-600" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => loadAll()}
            className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
          >
            Retry
          </button>
        </div>
      )}

      {/* CSV Upload Zone + Job History */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-5">
          <h2 className="text-base font-semibold text-slate-900">
            Batch Invoice CSV Ingestion
          </h2>
          <p className="mt-1 text-xs text-slate-500">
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
            className={`mt-4 flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-8 text-center transition-colors ${
              dragActive
                ? "border-indigo-500 bg-indigo-50/60"
                : "border-slate-300 bg-slate-50/70 hover:border-slate-400"
            }`}
          >
            {uploading ? (
              <>
                <Loader2 className="h-9 w-9 animate-spin text-indigo-600" />
                <p className="mt-3 text-sm font-semibold text-slate-800">
                  Cleaning &amp; Scoring Transactions…
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Running batch Churn + CLV inference and upserting to Supabase.
                </p>
              </>
            ) : (
              <>
                <div className="flex h-11 w-11 items-center justify-center rounded-full bg-indigo-50 text-indigo-600">
                  <UploadCloud className="h-6 w-6" aria-hidden="true" />
                </div>
                <p className="mt-3 text-sm font-semibold text-slate-800">
                  Drop an invoice CSV here, or select a file
                </p>
                <p className="mt-1 text-xs text-slate-500">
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
                  className="mt-4 inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-indigo-700"
                >
                  <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
                  Choose CSV File
                </button>
              </>
            )}
          </div>

          <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
            <span className="font-semibold text-slate-800">
              Expected Schema:{" "}
            </span>
            <code className="font-mono text-[11px] text-slate-700">
              Invoice, StockCode, Quantity, InvoiceDate, Price, Customer ID
            </code>
          </div>

          {uploadSuccess && (
            <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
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
            <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-900">
              <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <div>
                <div className="font-semibold">Upload Failed</div>
                <div className="mt-0.5">{uploadError}</div>
              </div>
            </div>
          )}
        </div>

        {/* Batch Job History Table */}
        <div className="rounded-xl border border-slate-200 bg-white shadow-sm lg:col-span-7">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Batch Job History
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                20 most recent CSV ingestion runs recorded in PostgreSQL.
              </p>
            </div>
            <button
              type="button"
              onClick={refreshJobsOnly}
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
            >
              Sync Jobs
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3">Filename</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Raw → Cleaned</th>
                  <th className="px-4 py-3 text-right">Scored</th>
                  <th className="px-5 py-3">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {jobs.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-5 py-10 text-center text-xs text-slate-500"
                    >
                      No batch CSV upload jobs recorded yet. Database is
                      currently populated from the initial 5,249-customer seed.
                    </td>
                  </tr>
                ) : (
                  jobs.map((job) => (
                    <tr key={job.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3">
                        <div className="font-medium text-slate-900">
                          {job.filename}
                        </div>
                        {job.error_message && (
                          <div className="mt-0.5 max-w-xs truncate text-[11px] text-red-600">
                            {job.error_message}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <JobStatusBadge status={job.status} />
                      </td>
                      <td className="px-4 py-3 text-right text-xs text-slate-700 tabular-nums">
                        {formatNumber(job.raw_rows)} →{" "}
                        {formatNumber(job.cleaned_rows)}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-slate-900 tabular-nums">
                        {formatNumber(job.customers_scored)}
                      </td>
                      <td className="px-5 py-3 text-xs text-slate-500 tabular-nums">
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
            {/* Grouped BarChart */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-8">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Churn Classification Model Comparison
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Held-out evaluation metrics (%) from{" "}
                    <code className="font-mono text-[11px]">metrics.json</code>
                  </p>
                </div>
                <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
                  Production: {metrics.best_churn_model}
                </span>
              </div>

              <div className="mt-4 h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={chartData}
                    margin={{ top: 10, right: 16, bottom: 8, left: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis
                      dataKey="Model"
                      tick={{ fontSize: 11, fill: "#475569" }}
                    />
                    <YAxis
                      domain={[0, 100]}
                      unit="%"
                      tick={{ fontSize: 11, fill: "#64748B" }}
                    />
                    <Tooltip
                      formatter={(value: unknown) => `${Number(value).toFixed(2)}%`}
                    />
                    <Legend wrapperStyle={{ fontSize: "12px" }} />
                    <Bar dataKey="Test ROC-AUC" fill="#4F46E5" radius={[3, 3, 0, 0]} />
                    <Bar dataKey="Accuracy" fill="#0EA5E9" radius={[3, 3, 0, 0]} />
                    <Bar dataKey="Precision" fill="#10B981" radius={[3, 3, 0, 0]} />
                    <Bar dataKey="Recall" fill="#F59E0B" radius={[3, 3, 0, 0]} />
                    <Bar dataKey="F1-Score" fill="#8B5CF6" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* CLV Regression Card */}
            <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  CLV Regression Benchmarks
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  TransformedTargetRegressor (XGBRegressor with log1p/expm1)
                  90-day spend forecast accuracy.
                </p>

                <div className="mt-5 space-y-3">
                  <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
                    <div>
                      <div className="text-xs font-medium text-slate-500">
                        Mean Absolute Error (MAE)
                      </div>
                      <div className="text-[11px] text-slate-400">
                        Average 90d spend error
                      </div>
                    </div>
                    <div className="text-lg font-bold text-slate-900 tabular-nums">
                      {formatGBP(metrics.clv_metrics.MAE)}
                    </div>
                  </div>

                  <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
                    <div>
                      <div className="text-xs font-medium text-slate-500">
                        Root Mean Squared Error (RMSE)
                      </div>
                      <div className="text-[11px] text-slate-400">
                        Sensitive to whale variance
                      </div>
                    </div>
                    <div className="text-lg font-bold text-slate-900 tabular-nums">
                      {formatGBP(metrics.clv_metrics.RMSE)}
                    </div>
                  </div>

                  <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
                    <div>
                      <div className="text-xs font-medium text-slate-500">
                        R² Coefficient
                      </div>
                      <div className="text-[11px] text-slate-400">
                        Explained variance ratio
                      </div>
                    </div>
                    <div className="text-lg font-bold text-indigo-700 tabular-nums">
                      {metrics.clv_metrics.R2.toFixed(4)}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Detailed Churn Comparison Table */}
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-200 px-5 py-4">
              <h2 className="text-base font-semibold text-slate-900">
                Full Churn Model Evaluation Table
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-5 py-3">Model</th>
                    <th className="px-4 py-3 text-right">CV ROC-AUC</th>
                    <th className="px-4 py-3 text-right">Train ROC-AUC</th>
                    <th className="px-4 py-3 text-right">Test ROC-AUC</th>
                    <th className="px-4 py-3 text-right">Accuracy</th>
                    <th className="px-4 py-3 text-right">Precision</th>
                    <th className="px-4 py-3 text-right">Recall</th>
                    <th className="px-5 py-3 text-right">F1-Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white tabular-nums">
                  {metrics.churn_comparison.map((row) => {
                    const isProd = row.Model === metrics.best_churn_model;
                    const isShap = row.Model === "XGBoost";
                    return (
                      <tr key={row.Model} className="hover:bg-slate-50/70">
                        <td className="px-5 py-3.5 font-semibold text-slate-900">
                          <div className="flex items-center gap-2">
                            <span>{row.Model}</span>
                            {isProd && (
                              <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700">
                                Production
                              </span>
                            )}
                            {isShap && (
                              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                                SHAP
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-right text-slate-700">
                          {(row["CV ROC-AUC"] * 100).toFixed(2)}%
                        </td>
                        <td className="px-4 py-3.5 text-right text-slate-700">
                          {(row["Train ROC-AUC"] * 100).toFixed(2)}%
                        </td>
                        <td className="px-4 py-3.5 text-right font-semibold text-slate-900">
                          {(row["Test ROC-AUC"] * 100).toFixed(2)}%
                        </td>
                        <td className="px-4 py-3.5 text-right text-slate-700">
                          {(row.Accuracy * 100).toFixed(2)}%
                        </td>
                        <td className="px-4 py-3.5 text-right text-slate-700">
                          {(row.Precision * 100).toFixed(2)}%
                        </td>
                        <td className="px-4 py-3.5 text-right text-slate-700">
                          {(row.Recall * 100).toFixed(2)}%
                        </td>
                        <td className="px-5 py-3.5 text-right text-slate-700">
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
