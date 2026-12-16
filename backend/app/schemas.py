"""Pydantic v2 request and response schemas for all API endpoints."""

from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class ModelMetadata(BaseModel):
    """Loaded ML model class descriptions."""

    churn_model: str
    clv_model: str
    shap_model: str


class HealthResponse(BaseModel):
    """Service health, DB connectivity, and ML registry metadata."""

    status: str
    database: str
    models: ModelMetadata
    total_customers: int


class OverviewKpis(BaseModel):
    """Top-level executive KPIs computed directly from PostgreSQL."""

    total_customers: int
    high_risk_count: int
    churn_risk_rate: float
    avg_churn_probability: float
    total_predicted_clv: float
    total_revenue_at_risk: float
    high_risk_clv_exposure: float
    clv_threshold: float


class SegmentSummary(BaseModel):
    """Aggregated customer count, CLV, and risk metrics per quadrant segment."""

    segment: str
    customer_count: int
    total_clv: float
    revenue_at_risk: float
    avg_churn_probability: float


class ScatterPoint(BaseModel):
    """Single customer point for the Risk vs. Value scatter visualization."""

    customer_id: str
    churn_probability: float
    predicted_clv: float
    segment: str


class TopVipItem(BaseModel):
    """High-priority VIP customer at risk of churning."""

    customer_id: str
    churn_probability: float
    predicted_clv: float
    revenue_at_risk: float
    recency: float
    frequency: int
    recommended_action: str


class OverviewResponse(BaseModel):
    """Response payload for GET /api/overview."""

    kpis: OverviewKpis
    segments: list[SegmentSummary]
    scatter_sample: list[ScatterPoint]
    top_vips_at_risk: list[TopVipItem]


class CustomerListItem(BaseModel):
    """Flattened customer RFM + prediction row for directory listing."""

    customer_id: str
    segment: str
    churn_probability: float
    predicted_churn: bool
    predicted_clv: float
    revenue_at_risk: float
    recency: float
    tenure: float
    frequency: int
    monetary: float
    avg_order_value: float
    recommended_action: str


class PaginatedCustomersResponse(BaseModel):
    """Paginated response payload for GET /api/customers."""

    items: list[CustomerListItem]
    total: int
    page: int
    limit: int
    total_pages: int


class CustomerRfmDetail(BaseModel):
    """Full RFM+ feature values for a single customer."""

    customer_id: str
    recency: float
    tenure: float
    frequency: int
    monetary: float
    total_items: int
    unique_products: int
    avg_order_value: float
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class CustomerPredictionDetail(BaseModel):
    """Latest prediction details for a single customer."""

    customer_id: str
    churn_probability: float
    predicted_churn: bool
    predicted_clv: float
    revenue_at_risk: float
    segment: str
    recommended_action: str
    last_job_id: UUID | None
    scored_at: datetime

    model_config = ConfigDict(from_attributes=True)


class PredictionHistoryItem(BaseModel):
    """Historical prediction snapshot row."""

    id: int
    customer_id: str
    job_id: UUID | None
    churn_probability: float
    predicted_clv: float
    segment: str
    recorded_at: datetime

    model_config = ConfigDict(from_attributes=True)


class ShapContribution(BaseModel):
    """Single feature's SHAP attribution toward churn risk."""

    feature: str
    label: str
    value: float
    shap_value: float
    direction: Literal["increases_risk", "decreases_risk", "neutral"]


class ShapResponse(BaseModel):
    """On-demand SHAP explanation payload for a customer."""

    customer_id: str
    base_value: float
    shap_probability: float
    contributions: list[ShapContribution]


class Customer360Response(BaseModel):
    """Complete Customer 360 profile returned by GET /api/customers/{customer_id}."""

    rfm: CustomerRfmDetail
    prediction: CustomerPredictionDetail
    history: list[PredictionHistoryItem]
    shap: ShapResponse | None = None


class SimulateRequest(BaseModel):
    """Optional overrides for the What-If Retention Simulator."""

    recency: float | None = Field(default=None, ge=0.0)
    tenure: float | None = Field(default=None, ge=0.0)
    frequency: int | None = Field(default=None, ge=1)
    monetary: float | None = Field(default=None, ge=0.0)
    total_items: int | None = Field(default=None, ge=0)
    unique_products: int | None = Field(default=None, ge=0)
    avg_order_value: float | None = Field(default=None, ge=0.0)


class SimulateState(BaseModel):
    """Model scores and segment for either original or simulated features."""

    features: dict[str, float | int]
    churn_probability: float
    predicted_clv: float
    revenue_at_risk: float
    segment: str


class SimulateDeltas(BaseModel):
    """Comparison deltas between simulated and original states."""

    churn_probability_diff: float
    predicted_clv_diff: float
    segment_changed: bool


class SimulateResponse(BaseModel):
    """Response payload for POST /api/customers/{customer_id}/simulate."""

    customer_id: str
    original: SimulateState
    simulated: SimulateState
    deltas: SimulateDeltas


class UploadJobResponse(BaseModel):
    """Batch CSV ingestion job record."""

    id: UUID
    filename: str
    status: str
    raw_rows: int
    cleaned_rows: int
    customers_scored: int
    error_message: str | None
    created_at: datetime
    completed_at: datetime | None

    model_config = ConfigDict(from_attributes=True)
