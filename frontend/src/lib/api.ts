export type SegmentName =
  | "VIPs at Risk"
  | "Champions"
  | "Low-Value at Risk"
  | "Stable / Growing";

export type SortField =
  | "revenue_at_risk"
  | "churn_probability"
  | "predicted_clv"
  | "recency"
  | "frequency"
  | "monetary";

export type SortOrder = "asc" | "desc";
export type RiskLevel = "high" | "low";

export interface HealthResponse {
  status: string;
  database: string;
  models: {
    churn_model: string;
    clv_model: string;
    shap_model: string;
  };
  total_customers: number;
}

export interface OverviewKpis {
  total_customers: number;
  high_risk_count: number;
  churn_risk_rate: number;
  avg_churn_probability: number;
  total_predicted_clv: number;
  total_revenue_at_risk: number;
  high_risk_clv_exposure: number;
  clv_threshold: number;
}

export interface SegmentSummary {
  segment: SegmentName | string;
  customer_count: number;
  total_clv: number;
  revenue_at_risk: number;
  avg_churn_probability: number;
}

export interface ScatterPoint {
  customer_id: string;
  churn_probability: number;
  predicted_clv: number;
  segment: SegmentName | string;
}

export interface TopVipItem {
  customer_id: string;
  churn_probability: number;
  predicted_clv: number;
  revenue_at_risk: number;
  recency: number;
  frequency: number;
  recommended_action: string;
}

export interface OverviewResponse {
  kpis: OverviewKpis;
  segments: SegmentSummary[];
  scatter_sample: ScatterPoint[];
  top_vips_at_risk: TopVipItem[];
}

export interface CustomerListItem {
  customer_id: string;
  segment: SegmentName | string;
  churn_probability: number;
  predicted_churn: boolean;
  predicted_clv: number;
  revenue_at_risk: number;
  recency: number;
  tenure: number;
  frequency: number;
  monetary: number;
  avg_order_value: number;
  recommended_action: string;
}

export interface PaginatedCustomersResponse {
  items: CustomerListItem[];
  total: number;
  page: number;
  limit: number;
  total_pages: number;
}

export interface CustomerRfmDetail {
  customer_id: string;
  recency: number;
  tenure: number;
  frequency: number;
  monetary: number;
  total_items: number;
  unique_products: number;
  avg_order_value: number;
  updated_at: string;
}

export interface CustomerPredictionDetail {
  customer_id: string;
  churn_probability: number;
  predicted_churn: boolean;
  predicted_clv: number;
  revenue_at_risk: number;
  segment: SegmentName | string;
  recommended_action: string;
  last_job_id: string | null;
  scored_at: string;
}

export interface PredictionHistoryItem {
  id: number;
  customer_id: string;
  job_id: string | null;
  churn_probability: number;
  predicted_clv: number;
  segment: SegmentName | string;
  recorded_at: string;
}

export interface Customer360Response {
  rfm: CustomerRfmDetail;
  prediction: CustomerPredictionDetail;
  history: PredictionHistoryItem[];
  shap?: ShapResponse;
}

export interface ShapContribution {
  feature: string;
  label: string;
  value: number;
  shap_value: number;
  direction: "increases_risk" | "decreases_risk" | "neutral";
}

export interface ShapResponse {
  customer_id: string;
  base_value: number;
  shap_probability: number;
  contributions: ShapContribution[];
}

export interface SimulateRequest {
  recency?: number;
  tenure?: number;
  frequency?: number;
  monetary?: number;
  total_items?: number;
  unique_products?: number;
  avg_order_value?: number;
}

export interface SimulateState {
  features: Record<string, number>;
  churn_probability: number;
  predicted_clv: number;
  revenue_at_risk: number;
  segment: SegmentName | string;
}

export interface SimulateDeltas {
  churn_probability_diff: number;
  predicted_clv_diff: number;
  segment_changed: boolean;
}

export interface SimulateResponse {
  customer_id: string;
  original: SimulateState;
  simulated: SimulateState;
  deltas: SimulateDeltas;
}

export interface UploadJobResponse {
  id: string;
  filename: string;
  status: "pending" | "processing" | "completed" | "failed" | string;
  raw_rows: number;
  cleaned_rows: number;
  customers_scored: number;
  error_message: string | null;
  created_at: string;
  completed_at: string | null;
}

export interface ChurnComparisonRow {
  Model: string;
  "CV ROC-AUC": number;
  "Train ROC-AUC": number;
  "Test ROC-AUC": number;
  Accuracy: number;
  Precision: number;
  Recall: number;
  "F1-Score": number;
}

export interface ClvMetrics {
  MAE: number;
  RMSE: number;
  R2: number;
}

export interface ModelMetricsResponse {
  churn_comparison: ChurnComparisonRow[];
  best_churn_model: string;
  clv_metrics: ClvMetrics;
}

export interface CustomerQueryParams {
  search?: string;
  segment?: string;
  risk_level?: RiskLevel | "";
  sort_by?: SortField;
  sort_order?: SortOrder;
  page?: number;
  limit?: number;
}

export const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"
).replace(/\/+$/, "");

const CACHE_TTL_MS = 60_000;

interface CacheEntry<T> {
  data: T;
  expiresAt: number;
}

const apiCache = new Map<string, CacheEntry<unknown>>();

export const OVERVIEW_CACHE_KEY = "/api/overview";
export const JOBS_CACHE_KEY = "/api/jobs";
export const MODEL_METRICS_CACHE_KEY = "/api/models/metrics";

export function getCached<T>(key: string): T | null {
  const entry = apiCache.get(key);
  if (!entry) {
    return null;
  }
  if (Date.now() >= entry.expiresAt) {
    apiCache.delete(key);
    return null;
  }
  return entry.data as T;
}

function setCached<T>(key: string, data: T): void {
  apiCache.set(key, {
    data,
    expiresAt: Date.now() + CACHE_TTL_MS,
  });
}

export function clearApiCache(): void {
  apiCache.clear();
}

export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

async function fetchJson<T>(path: string, init?: RequestInit): Promise<T> {
  const url = `${API_BASE_URL}${path}`;
  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      cache: "no-store",
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw err;
    }
    throw new ApiError(
      0,
      "Unable to reach the RetentionIQ API. If the backend server is waking up, wait a few seconds and retry."
    );
  }

  if (!response.ok) {
    let detail = `Request failed with status ${response.status}`;
    try {
      const data = await response.json();
      if (typeof data?.detail === "string") {
        detail = data.detail;
      } else if (Array.isArray(data?.detail) && data.detail[0]?.msg) {
        detail = data.detail[0].msg;
      }
    } catch {
      // keep generic message
    }
    throw new ApiError(response.status, detail);
  }

  return (await response.json()) as T;
}

async function fetchJsonCached<T>(
  path: string,
  init?: RequestInit
): Promise<T> {
  const data = await fetchJson<T>(path, init);
  setCached(path, data);
  return data;
}

export function getHealth(signal?: AbortSignal): Promise<HealthResponse> {
  return fetchJson<HealthResponse>("/api/health", { signal });
}

export function getOverview(signal?: AbortSignal): Promise<OverviewResponse> {
  return fetchJsonCached<OverviewResponse>(OVERVIEW_CACHE_KEY, { signal });
}

function toCustomerSearchParams(
  params: CustomerQueryParams,
  includePagination: boolean
): URLSearchParams {
  const qs = new URLSearchParams();
  if (params.search && params.search.trim()) {
    qs.set("search", params.search.trim());
  }
  if (params.segment && params.segment.trim()) {
    qs.set("segment", params.segment.trim());
  }
  if (params.risk_level) {
    qs.set("risk_level", params.risk_level);
  }
  if (params.sort_by) {
    qs.set("sort_by", params.sort_by);
  }
  if (params.sort_order) {
    qs.set("sort_order", params.sort_order);
  }
  if (includePagination) {
    if (params.page !== undefined) {
      qs.set("page", String(params.page));
    }
    if (params.limit !== undefined) {
      qs.set("limit", String(params.limit));
    }
  }
  return qs;
}

export function getCustomersCacheKey(
  params: CustomerQueryParams = {}
): string {
  const qs = toCustomerSearchParams(params, true).toString();
  return `/api/customers${qs ? `?${qs}` : ""}`;
}

export function getCustomers(
  params: CustomerQueryParams = {},
  signal?: AbortSignal
): Promise<PaginatedCustomersResponse> {
  return fetchJsonCached<PaginatedCustomersResponse>(
    getCustomersCacheKey(params),
    { signal }
  );
}

export function buildExportUrl(params: CustomerQueryParams = {}): string {
  const qs = toCustomerSearchParams(params, false).toString();
  return `${API_BASE_URL}/api/customers/export${qs ? `?${qs}` : ""}`;
}

export function getCustomer360CacheKey(
  customerId: string,
  includeShap = false
): string {
  const base = `/api/customers/${encodeURIComponent(customerId)}`;
  return includeShap ? `${base}?include_shap=true` : base;
}

export function getCustomer360(
  customerId: string,
  signal?: AbortSignal,
  options?: { includeShap?: boolean }
): Promise<Customer360Response> {
  return fetchJsonCached<Customer360Response>(
    getCustomer360CacheKey(customerId, Boolean(options?.includeShap)),
    { signal }
  );
}

export function getCustomerShapCacheKey(customerId: string): string {
  return `/api/customers/${encodeURIComponent(customerId)}/shap`;
}

export function getCustomerShap(
  customerId: string,
  signal?: AbortSignal
): Promise<ShapResponse> {
  return fetchJsonCached<ShapResponse>(getCustomerShapCacheKey(customerId), {
    signal,
  });
}

export function simulateCustomer(
  customerId: string,
  payload: SimulateRequest,
  signal?: AbortSignal
): Promise<SimulateResponse> {
  return fetchJson<SimulateResponse>(
    `/api/customers/${encodeURIComponent(customerId)}/simulate`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal,
    }
  );
}

export async function uploadInvoicesCsv(
  file: File,
  signal?: AbortSignal
): Promise<UploadJobResponse> {
  const formData = new FormData();
  formData.append("file", file);
  const job = await fetchJson<UploadJobResponse>("/api/upload", {
    method: "POST",
    body: formData,
    signal,
  });
  clearApiCache();
  return job;
}

export function getJobs(signal?: AbortSignal): Promise<UploadJobResponse[]> {
  return fetchJsonCached<UploadJobResponse[]>(JOBS_CACHE_KEY, { signal });
}

export function getModelMetrics(
  signal?: AbortSignal
): Promise<ModelMetricsResponse> {
  return fetchJsonCached<ModelMetricsResponse>(MODEL_METRICS_CACHE_KEY, {
    signal,
  });
}
