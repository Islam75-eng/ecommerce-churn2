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
  getCached,
  getCustomers,
  getCustomersCacheKey,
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

  const cacheKey = useMemo(
    () => getCustomersCacheKey(queryParams),
    [queryParams]
  );

  const [searchInput, setSearchInput] = useState(urlSearch);
  const [data, setData] = useState<PaginatedCustomersResponse | null>(() =>
    getCached<PaginatedCustomersResponse>(getCustomersCacheKey(queryParams))
  );
  const [loading, setLoading] = useState<boolean>(
    () => getCached<PaginatedCustomersResponse>(getCustomersCacheKey(queryParams)) === null
  );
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

  const fetchList = useCallback(
    async (signal?: AbortSignal, options?: { silent?: boolean }) => {
      if (!options?.silent) {
        setLoading(true);
      }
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
    const cached = getCached<PaginatedCustomersResponse>(cacheKey);
    if (cached !== null) {
      setData(cached);
      setLoading(false);
      fetchList(controller.signal, { silent: true });
    } else {
      setData(null);
      setLoading(true);
      fetchList(controller.signal);
    }
    return () => controller.abort();
  }, [cacheKey, fetchList]);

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
          <h1 className="text-[28px] font-bold tracking-tight text-[#141414]">
            Retention Action Center
          </h1>
          <p className="mt-1 text-sm text-[#787774]">
            Filter, prioritize, and export customer retention lists powered by
            live PostgreSQL scoring.
          </p>
        </div>

        <a
          href={exportUrl}
          className="inline-flex items-center gap-2 self-start rounded-full bg-[#141414] px-5 py-2.5 text-sm font-medium text-white shadow-sm transition hover:bg-[#2A2A2A]"
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          Export CSV
        </a>
      </div>

      {/* Filter & Action Toolbar */}
      <div className="space-y-4 rounded-[24px] border border-[#ECEAE4] bg-white p-5 shadow-[0_2px_12px_rgba(0,0,0,0.03)]">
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
                className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? "bg-[#141414] text-white"
                    : "border border-[#E5E3DC] bg-white text-[#141414] hover:bg-[#FAF9F6]"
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
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search by Customer ID (e.g. 12346)…"
              aria-label="Search by Customer ID"
              className="w-full rounded-full border border-[#E8E6DF] bg-white py-2.5 pl-5 pr-12 text-sm text-[#141414] shadow-[0_2px_8px_rgba(0,0,0,0.03)] placeholder:text-[#8C8B85] focus:border-[#141414] focus:outline-none focus:ring-1 focus:ring-[#141414]"
            />
            <span
              className="pointer-events-none absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-[#141414] text-white"
              aria-hidden="true"
            >
              <Search className="h-3.5 w-3.5" />
            </span>
          </div>

          <div className="md:col-span-3">
            <select
              aria-label="Filter by risk level"
              value={urlRiskLevel}
              onChange={(e) =>
                updateUrlParams({ risk_level: e.target.value, page: 1 })
              }
              className="w-full rounded-full border border-[#E5E3DC] bg-white px-4 py-2.5 text-sm text-[#141414] focus:border-[#141414] focus:outline-none focus:ring-1 focus:ring-[#141414]"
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
              className="w-full rounded-full border border-[#E5E3DC] bg-white px-4 py-2.5 text-sm text-[#141414] focus:border-[#141414] focus:outline-none focus:ring-1 focus:ring-[#141414]"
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
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#E5E3DC] bg-white px-4 py-2.5 text-xs font-semibold uppercase text-[#141414] transition hover:bg-[#FAF9F6]"
            >
              <ArrowDownUp className="h-3.5 w-3.5" aria-hidden="true" />
              {urlSortOrder}
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="flex items-center justify-between rounded-[24px] border border-[#FECACA] bg-[#FEF2F2] p-4 text-sm text-[#991B1B]">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-[#DC2626]" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => fetchList()}
            className="rounded-full bg-[#DC2626] px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-[#B91C1C]"
          >
            Retry
          </button>
        </div>
      )}

      {/* Data Table */}
      <div className="overflow-hidden rounded-[24px] border border-[#ECEAE4] bg-white shadow-[0_2px_12px_rgba(0,0,0,0.03)]">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-[#F2F1EC] text-sm">
            <thead className="bg-[#FAF9F6] text-left text-xs font-semibold uppercase tracking-wider text-[#787774]">
              <tr>
                <th className="px-6 py-4">Customer ID</th>
                <th className="px-4 py-4">Segment</th>
                <th className="px-4 py-4">Churn Risk</th>
                <th className="px-4 py-4 text-right">Predicted CLV</th>
                <th className="px-4 py-4 text-right">Revenue at Risk</th>
                <th className="px-4 py-4 text-right">Recency</th>
                <th className="px-4 py-4 text-right">Frequency</th>
                <th className="px-4 py-4">Recommended Action</th>
                <th className="px-6 py-4 text-right">Inspect</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2F1EC] bg-white">
              {loading && !data ? (
                Array.from({ length: 8 }).map((_, idx) => (
                  <tr key={idx} className="animate-pulse">
                    <td colSpan={9} className="px-6 py-4">
                      <div className="h-4 w-full rounded-full bg-[#F4F3EF]" />
                    </td>
                  </tr>
                ))
              ) : data && data.items.length === 0 ? (
                <tr>
                  <td
                    colSpan={9}
                    className="px-6 py-12 text-center text-sm text-[#787774]"
                  >
                    <p className="font-semibold text-[#141414]">
                      No customers matched the active filters.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setSearchInput("");
                        router.replace("/customers");
                      }}
                      className="mt-3 rounded-full border border-[#E5E3DC] bg-white px-4 py-1.5 text-xs font-semibold text-[#141414] transition hover:bg-[#FAF9F6]"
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
                      ? "bg-[#EF4444]"
                      : pct >= 35
                      ? "bg-[#F59E0B]"
                      : "bg-[#22C55E]";
                  return (
                    <tr
                      key={item.customer_id}
                      className="transition-colors hover:bg-[#FAF9F6]"
                    >
                      <td className="px-6 py-3.5 font-semibold text-[#141414] tabular-nums">
                        #{item.customer_id}
                      </td>
                      <td className="px-4 py-3.5">
                        <SegmentBadge segment={item.segment} />
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-2.5">
                          <div className="h-1.5 w-20 overflow-hidden rounded-full bg-[#F0EFEA]">
                            <div
                              className={`h-full rounded-full ${barColor}`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <span className="text-xs font-semibold text-[#141414] tabular-nums">
                            {formatPercent(item.churn_probability)}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-right text-[#141414] tabular-nums">
                        {formatGBP(item.predicted_clv)}
                      </td>
                      <td className="px-4 py-3.5 text-right font-semibold text-[#141414] tabular-nums">
                        {formatGBP(item.revenue_at_risk)}
                      </td>
                      <td className="px-4 py-3.5 text-right text-[#787774] tabular-nums">
                        {formatDays(item.recency)}
                      </td>
                      <td className="px-4 py-3.5 text-right text-[#787774] tabular-nums">
                        {formatNumber(item.frequency)}
                      </td>
                      <td className="max-w-xs px-4 py-3.5 text-xs text-[#787774]">
                        {item.recommended_action}
                      </td>
                      <td className="px-6 py-3.5 text-right">
                        <Link
                          href={`/customers/${encodeURIComponent(item.customer_id)}`}
                          className="inline-flex items-center gap-1 rounded-full border border-[#E5E3DC] bg-white px-3 py-1 text-xs font-semibold text-[#141414] transition hover:bg-[#141414] hover:text-white"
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
          <div className="flex flex-col gap-3 border-t border-[#F2F1EC] bg-[#FAF9F6]/60 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="text-xs text-[#787774] tabular-nums">
              Showing{" "}
              <span className="font-semibold text-[#141414]">
                {formatNumber(startRow)}–{formatNumber(endRow)}
              </span>{" "}
              of{" "}
              <span className="font-semibold text-[#141414]">
                {formatNumber(data.total)}
              </span>{" "}
              customers
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={data.page <= 1 || loading}
                onClick={() => updateUrlParams({ page: data.page - 1 })}
                className="inline-flex items-center gap-1 rounded-full border border-[#E5E3DC] bg-white px-3.5 py-1.5 text-xs font-medium text-[#141414] transition hover:bg-[#FAF9F6] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Previous
              </button>
              <span className="px-2 text-xs font-medium text-[#787774] tabular-nums">
                Page {data.page} of {Math.max(1, data.total_pages)}
              </span>
              <button
                type="button"
                disabled={data.page >= data.total_pages || loading}
                onClick={() => updateUrlParams({ page: data.page + 1 })}
                className="inline-flex items-center gap-1 rounded-full border border-[#E5E3DC] bg-white px-3.5 py-1.5 text-xs font-medium text-[#141414] transition hover:bg-[#FAF9F6] disabled:cursor-not-allowed disabled:opacity-50"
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
          <div className="h-8 w-64 rounded-full bg-[#E8E6DF]" />
          <div className="h-28 rounded-[24px] border border-[#ECEAE4] bg-white" />
          <div className="h-96 rounded-[24px] border border-[#ECEAE4] bg-white" />
        </div>
      }
    >
      <RetentionActionCenterInner />
    </Suspense>
  );
}
