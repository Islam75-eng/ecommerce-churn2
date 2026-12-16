"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowDownUp,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Download,
  Search,
} from "lucide-react";
import {
  buildExportUrl,
  getCustomers,
  type PaginatedCustomersResponse,
  type RiskLevel,
  type SortField,
  type SortOrder,
} from "@/lib/api";
import {
  formatDays,
  formatGBP,
  formatNumber,
  formatPercent,
} from "@/lib/formatters";
import { SegmentBadge } from "@/components/SegmentBadge";

const SEGMENT_PILLS = [
  "",
  "VIPs at Risk",
  "Champions",
  "Low-Value at Risk",
  "Stable / Growing",
] as const;

const SORT_OPTIONS: Array<{ value: SortField; label: string }> = [
  { value: "revenue_at_risk", label: "Revenue at Risk" },
  { value: "churn_probability", label: "Churn Probability" },
  { value: "predicted_clv", label: "Predicted CLV" },
  { value: "recency", label: "Recency (Days)" },
  { value: "frequency", label: "Frequency (Orders)" },
  { value: "monetary", label: "Historical Spend" },
];

function RetentionActionCenterInner() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const urlSearch = searchParams.get("search") ?? "";
  const urlSegment = searchParams.get("segment") ?? "";
  const urlRiskLevel = (searchParams.get("risk_level") ?? "") as RiskLevel | "";
  const urlSortBy = (searchParams.get("sort_by") ?? "revenue_at_risk") as SortField;
  const urlSortOrder = (searchParams.get("sort_order") ?? "desc") as SortOrder;
  const urlPage = Math.max(1, Number(searchParams.get("page") ?? "1") || 1);

  const [searchInput, setSearchInput] = useState(urlSearch);
  const [data, setData] = useState<PaginatedCustomersResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setSearchInput(urlSearch);
  }, [urlSearch]);

  const updateUrlParams = useCallback(
    (updates: Record<string, string | number | undefined>) => {
      const next = new URLSearchParams(searchParams.toString());
      for (const [key, val] of Object.entries(updates)) {
        if (val === undefined || val === "" || (key === "page" && Number(val) <= 1)) {
          next.delete(key);
        } else {
          next.set(key, String(val));
        }
      }
      const qs = next.toString();
      router.replace(qs ? `/customers?${qs}` : "/customers", { scroll: false });
    },
    [router, searchParams]
  );

  // Debounced search sync (300ms)
  useEffect(() => {
    const trimmed = searchInput.trim();
    if (trimmed === urlSearch.trim()) {
      return;
    }
    const timer = setTimeout(() => {
      updateUrlParams({ search: trimmed, page: 1 });
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput, updateUrlParams, urlSearch]);

  const queryParams = useMemo(
    () => ({
      search: urlSearch || undefined,
      segment: urlSegment || undefined,
      risk_level: urlRiskLevel || undefined,
      sort_by: urlSortBy,
      sort_order: urlSortOrder,
      page: urlPage,
      limit: 20,
    }),
    [urlPage, urlRiskLevel, urlSearch, urlSegment, urlSortBy, urlSortOrder]
  );

  const fetchList = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setError(null);
      try {
        const res = await getCustomers(queryParams, signal);
        setData(res);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        setError(
          err instanceof Error ? err.message : "Failed to load customers."
        );
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [queryParams]
  );

  useEffect(() => {
    const controller = new AbortController();
    fetchList(controller.signal);
    return () => controller.abort();
  }, [fetchList]);

  const exportUrl = useMemo(() => buildExportUrl(queryParams), [queryParams]);

  const startRow =
    data && data.total > 0 ? (data.page - 1) * data.limit + 1 : 0;
  const endRow =
    data && data.total > 0
      ? Math.min(data.total, data.page * data.limit)
      : 0;

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Retention Action Center
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Filter, prioritize, and export customer retention lists powered by
            live PostgreSQL scoring.
          </p>
        </div>

        <a
          href={exportUrl}
          className="inline-flex items-center gap-2 self-start rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700"
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          Export CSV
        </a>
      </div>

      {/* Filter & Action Toolbar */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm space-y-4">
        {/* Segment Pills */}
        <div className="flex flex-wrap items-center gap-2">
          {SEGMENT_PILLS.map((pill) => {
            const active = urlSegment === pill;
            const label = pill === "" ? "All Segments" : pill;
            return (
              <button
                key={label}
                type="button"
                onClick={() => updateUrlParams({ segment: pill, page: 1 })}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? "bg-indigo-600 text-white shadow-sm"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        {/* Search, Risk Level & Sort */}
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="relative md:col-span-5">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search by Customer ID (e.g. 12346)…"
              aria-label="Search by Customer ID"
              className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>

          <div className="md:col-span-3">
            <select
              aria-label="Filter by risk level"
              value={urlRiskLevel}
              onChange={(e) =>
                updateUrlParams({ risk_level: e.target.value, page: 1 })
              }
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            >
              <option value="">All Risk Levels</option>
              <option value="high">High Risk (≥ 50%)</option>
              <option value="low">Low Risk (&lt; 50%)</option>
            </select>
          </div>

          <div className="flex items-center gap-2 md:col-span-4">
            <select
              aria-label="Sort customers by"
              value={urlSortBy}
              onChange={(e) =>
                updateUrlParams({ sort_by: e.target.value, page: 1 })
              }
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            >
              {SORT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  Sort: {opt.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() =>
                updateUrlParams({
                  sort_order: urlSortOrder === "desc" ? "asc" : "desc",
                  page: 1,
                })
              }
              aria-label={`Sort direction: ${urlSortOrder}`}
              title={`Toggle sort order (currently ${urlSortOrder.toUpperCase()})`}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold uppercase text-slate-700 hover:bg-slate-50"
            >
              <ArrowDownUp className="h-3.5 w-3.5" aria-hidden="true" />
              {urlSortOrder}
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="flex items-center justify-between rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-red-600" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => fetchList()}
            className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
          >
            Retry
          </button>
        </div>
      )}

      {/* Data Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-5 py-3.5">Customer ID</th>
                <th className="px-4 py-3.5">Segment</th>
                <th className="px-4 py-3.5">Churn Risk</th>
                <th className="px-4 py-3.5 text-right">Predicted CLV</th>
                <th className="px-4 py-3.5 text-right">Revenue at Risk</th>
                <th className="px-4 py-3.5 text-right">Recency</th>
                <th className="px-4 py-3.5 text-right">Frequency</th>
                <th className="px-4 py-3.5">Recommended Action</th>
                <th className="px-5 py-3.5 text-right">Inspect</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {loading && !data ? (
                Array.from({ length: 8 }).map((_, idx) => (
                  <tr key={idx} className="animate-pulse">
                    <td colSpan={9} className="px-5 py-4">
                      <div className="h-4 w-full rounded bg-slate-100" />
                    </td>
                  </tr>
                ))
              ) : data && data.items.length === 0 ? (
                <tr>
                  <td
                    colSpan={9}
                    className="px-5 py-12 text-center text-sm text-slate-500"
                  >
                    <p className="font-medium text-slate-800">
                      No customers matched the active filters.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setSearchInput("");
                        router.replace("/customers");
                      }}
                      className="mt-2 text-xs font-semibold text-indigo-600 hover:underline"
                    >
                      Clear all filters
                    </button>
                  </td>
                </tr>
              ) : (
                data?.items.map((item) => {
                  const pct = Math.min(100, Math.max(0, item.churn_probability * 100));
                  const barColor =
                    pct >= 50
                      ? "bg-red-500"
                      : pct >= 35
                      ? "bg-amber-500"
                      : "bg-emerald-500";
                  return (
                    <tr key={item.customer_id} className="hover:bg-slate-50/80">
                      <td className="px-5 py-3.5 font-semibold text-slate-900 tabular-nums">
                        #{item.customer_id}
                      </td>
                      <td className="px-4 py-3.5">
                        <SegmentBadge segment={item.segment} />
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-2.5">
                          <div className="h-2 w-20 overflow-hidden rounded-full bg-slate-100">
                            <div
                              className={`h-full rounded-full ${barColor}`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <span className="text-xs font-semibold text-slate-800 tabular-nums">
                            {formatPercent(item.churn_probability)}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-right text-slate-800 tabular-nums">
                        {formatGBP(item.predicted_clv)}
                      </td>
                      <td className="px-4 py-3.5 text-right font-semibold text-slate-900 tabular-nums">
                        {formatGBP(item.revenue_at_risk)}
                      </td>
                      <td className="px-4 py-3.5 text-right text-slate-600 tabular-nums">
                        {formatDays(item.recency)}
                      </td>
                      <td className="px-4 py-3.5 text-right text-slate-600 tabular-nums">
                        {formatNumber(item.frequency)}
                      </td>
                      <td className="max-w-xs px-4 py-3.5 text-xs text-slate-600">
                        {item.recommended_action}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <Link
                          href={`/customers/${encodeURIComponent(item.customer_id)}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-indigo-600 hover:border-indigo-300 hover:bg-indigo-50"
                        >
                          Inspect
                          <ArrowRight className="h-3 w-3" aria-hidden="true" />
                        </Link>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {data && (
          <div className="flex flex-col gap-3 border-t border-slate-200 bg-slate-50/70 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="text-xs text-slate-600 tabular-nums">
              Showing{" "}
              <span className="font-semibold text-slate-900">
                {formatNumber(startRow)}–{formatNumber(endRow)}
              </span>{" "}
              of{" "}
              <span className="font-semibold text-slate-900">
                {formatNumber(data.total)}
              </span>{" "}
              customers
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={data.page <= 1 || loading}
                onClick={() => updateUrlParams({ page: data.page - 1 })}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Previous
              </button>
              <span className="px-2 text-xs font-medium text-slate-600 tabular-nums">
                Page {data.page} of {Math.max(1, data.total_pages)}
              </span>
              <button
                type="button"
                disabled={data.page >= data.total_pages || loading}
                onClick={() => updateUrlParams({ page: data.page + 1 })}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Next
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function RetentionActionCenterPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4 animate-pulse">
          <div className="h-8 w-64 rounded bg-slate-200" />
          <div className="h-28 rounded-xl bg-white border border-slate-200" />
          <div className="h-96 rounded-xl bg-white border border-slate-200" />
        </div>
      }
    >
      <RetentionActionCenterInner />
    </Suspense>
  );
}
