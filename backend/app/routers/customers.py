"""Customer directory, CSV export, Customer 360 profile, SHAP, and What-If simulator."""

import csv
import io
import math
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import StreamingResponse
from sqlalchemy import asc, desc, func, select
from sqlalchemy.orm import Session

from app.database import get_read_db
from app.ml.explain import compute_shap_explanation, simulate_customer
from app.ml.segmentation import CHURN_THRESHOLD, get_live_clv_threshold
from app.models import CustomerPrediction, CustomerRFM, PredictionHistory
from app.schemas import (
    Customer360Response,
    CustomerListItem,
    CustomerPredictionDetail,
    CustomerRfmDetail,
    PaginatedCustomersResponse,
    PredictionHistoryItem,
    ShapResponse,
    SimulateRequest,
    SimulateResponse,
)

router = APIRouter(prefix="/api/customers", tags=["customers"])

SortField = Literal[
    "revenue_at_risk",
    "churn_probability",
    "predicted_clv",
    "recency",
    "frequency",
    "monetary",
]
SortOrder = Literal["asc", "desc"]
RiskLevel = Literal["high", "low"]

SORT_COLUMN_MAP = {
    "revenue_at_risk": CustomerPrediction.revenue_at_risk,
    "churn_probability": CustomerPrediction.churn_probability,
    "predicted_clv": CustomerPrediction.predicted_clv,
    "recency": CustomerRFM.recency,
    "frequency": CustomerRFM.frequency,
    "monetary": CustomerRFM.monetary,
}


def _escape_like(value: str) -> str:
    return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def _sanitize_csv_cell(value: object) -> object:
    """Guard against spreadsheet formula injection on string cells."""
    if isinstance(value, str) and value and value[0] in ("=", "+", "-", "@", "\t", "\r"):
        return "'" + value
    return value


def _build_filtered_query(
    search: str | None,
    segment: str | None,
    risk_level: RiskLevel | None,
    sort_by: SortField,
    sort_order: SortOrder,
):
    """Build the joined RFM + Prediction query with safe filtering and ordering."""
    stmt = select(
        CustomerRFM.customer_id,
        CustomerPrediction.segment,
        CustomerPrediction.churn_probability,
        CustomerPrediction.predicted_churn,
        CustomerPrediction.predicted_clv,
        CustomerPrediction.revenue_at_risk,
        CustomerRFM.recency,
        CustomerRFM.tenure,
        CustomerRFM.frequency,
        CustomerRFM.monetary,
        CustomerRFM.avg_order_value,
        CustomerPrediction.recommended_action,
    ).join(CustomerPrediction, CustomerPrediction.customer_id == CustomerRFM.customer_id)

    if search and search.strip():
        pattern = f"%{_escape_like(search.strip())}%"
        stmt = stmt.where(CustomerRFM.customer_id.ilike(pattern, escape="\\"))

    if segment and segment.strip():
        stmt = stmt.where(CustomerPrediction.segment == segment.strip())

    if risk_level == "high":
        stmt = stmt.where(CustomerPrediction.churn_probability >= CHURN_THRESHOLD)
    elif risk_level == "low":
        stmt = stmt.where(CustomerPrediction.churn_probability < CHURN_THRESHOLD)

    sort_col = SORT_COLUMN_MAP[sort_by]
    order_fn = asc if sort_order == "asc" else desc
    stmt = stmt.order_by(order_fn(sort_col), CustomerRFM.customer_id.asc())
    return stmt


@router.get("", response_model=PaginatedCustomersResponse)
def list_customers(
    search: str | None = Query(default=None),
    segment: str | None = Query(default=None),
    risk_level: RiskLevel | None = Query(default=None),
    sort_by: SortField = Query(default="revenue_at_risk"),
    sort_order: SortOrder = Query(default="desc"),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_read_db),
) -> PaginatedCustomersResponse:
    """Return a paginated, filtered, and sorted list of customer retention profiles."""
    base_stmt = _build_filtered_query(search, segment, risk_level, sort_by, sort_order)

    offset = (page - 1) * limit
    paginated_stmt = (
        base_stmt.add_columns(func.count().over().label("total_count"))
        .offset(offset)
        .limit(limit)
    )
    rows = db.execute(paginated_stmt).all()

    if rows:
        total = int(rows[0].total_count)
    elif page > 1:
        count_stmt = select(func.count()).select_from(
            base_stmt.order_by(None).subquery()
        )
        total = int(db.execute(count_stmt).scalar_one())
    else:
        total = 0

    total_pages = max(1, math.ceil(total / limit)) if total > 0 else 0

    items = [
        CustomerListItem(
            customer_id=str(row.customer_id),
            segment=str(row.segment),
            churn_probability=round(float(row.churn_probability), 4),
            predicted_churn=bool(row.predicted_churn),
            predicted_clv=round(float(row.predicted_clv), 2),
            revenue_at_risk=round(float(row.revenue_at_risk), 2),
            recency=round(float(row.recency), 2),
            tenure=round(float(row.tenure), 2),
            frequency=int(row.frequency),
            monetary=round(float(row.monetary), 2),
            avg_order_value=round(float(row.avg_order_value), 2),
            recommended_action=str(row.recommended_action),
        )
        for row in rows
    ]

    return PaginatedCustomersResponse(
        items=items,
        total=total,
        page=page,
        limit=limit,
        total_pages=total_pages,
    )


@router.get("/export")
def export_customers_csv(
    search: str | None = Query(default=None),
    segment: str | None = Query(default=None),
    risk_level: RiskLevel | None = Query(default=None),
    sort_by: SortField = Query(default="revenue_at_risk"),
    sort_order: SortOrder = Query(default="desc"),
    db: Session = Depends(get_read_db),
) -> StreamingResponse:
    """Stream filtered customer retention list as a downloadable CSV file."""
    stmt = _build_filtered_query(search, segment, risk_level, sort_by, sort_order)

    def _csv_stream():
        buffer = io.StringIO()
        writer = csv.writer(buffer)
        writer.writerow(
            [
                "customer_id",
                "segment",
                "churn_probability",
                "predicted_churn",
                "predicted_clv",
                "revenue_at_risk",
                "recency",
                "tenure",
                "frequency",
                "monetary",
                "avg_order_value",
                "recommended_action",
            ]
        )
        yield buffer.getvalue()
        buffer.seek(0)
        buffer.truncate(0)

        result = db.execute(stmt)
        for partition in result.partitions(500):
            for row in partition:
                writer.writerow(
                    [
                        _sanitize_csv_cell(str(row.customer_id)),
                        _sanitize_csv_cell(str(row.segment)),
                        round(float(row.churn_probability), 4),
                        bool(row.predicted_churn),
                        round(float(row.predicted_clv), 2),
                        round(float(row.revenue_at_risk), 2),
                        round(float(row.recency), 2),
                        round(float(row.tenure), 2),
                        int(row.frequency),
                        round(float(row.monetary), 2),
                        round(float(row.avg_order_value), 2),
                        _sanitize_csv_cell(str(row.recommended_action)),
                    ]
                )
            yield buffer.getvalue()
            buffer.seek(0)
            buffer.truncate(0)

    return StreamingResponse(
        _csv_stream(),
        media_type="text/csv; charset=utf-8",
        headers={
            "Content-Disposition": 'attachment; filename="retention_action_list.csv"'
        },
    )


def _get_customer_or_404(db: Session, customer_id: str) -> CustomerRFM:
    customer = db.get(CustomerRFM, customer_id)
    if customer is None:
        raise HTTPException(
            status_code=404, detail=f"Customer '{customer_id}' not found."
        )
    return customer


@router.get(
    "/{customer_id}",
    response_model=Customer360Response,
    response_model_exclude_unset=True,
)
def get_customer_360(
    customer_id: str,
    include_shap: bool = Query(default=False),
    db: Session = Depends(get_read_db),
) -> Customer360Response:
    """Return complete Customer 360 RFM+ features, latest prediction, and history."""
    row = db.execute(
        select(CustomerRFM, CustomerPrediction)
        .outerjoin(
            CustomerPrediction,
            CustomerPrediction.customer_id == CustomerRFM.customer_id,
        )
        .where(CustomerRFM.customer_id == customer_id)
    ).one_or_none()
    if row is None:
        raise HTTPException(
            status_code=404, detail=f"Customer '{customer_id}' not found."
        )
    customer, prediction = row
    if prediction is None:
        raise HTTPException(
            status_code=404,
            detail=f"Prediction record for customer '{customer_id}' not found.",
        )

    history_rows = (
        db.execute(
            select(PredictionHistory)
            .where(PredictionHistory.customer_id == customer_id)
            .order_by(PredictionHistory.recorded_at.desc(), PredictionHistory.id.desc())
            .limit(50)
        )
        .scalars()
        .all()
    )

    if include_shap:
        return Customer360Response(
            rfm=CustomerRfmDetail.model_validate(customer),
            prediction=CustomerPredictionDetail.model_validate(prediction),
            history=[PredictionHistoryItem.model_validate(h) for h in history_rows],
            shap=compute_shap_explanation(customer),
        )

    return Customer360Response(
        rfm=CustomerRfmDetail.model_validate(customer),
        prediction=CustomerPredictionDetail.model_validate(prediction),
        history=[PredictionHistoryItem.model_validate(h) for h in history_rows],
    )


@router.get("/{customer_id}/shap", response_model=ShapResponse)
def get_customer_shap(
    customer_id: str, db: Session = Depends(get_read_db)
) -> ShapResponse:
    """Compute on-demand SHAP churn risk attribution for a customer."""
    customer = _get_customer_or_404(db, customer_id)
    return compute_shap_explanation(customer)


@router.post("/{customer_id}/simulate", response_model=SimulateResponse)
def post_customer_simulate(
    customer_id: str,
    payload: SimulateRequest,
    db: Session = Depends(get_read_db),
) -> SimulateResponse:
    """Execute live What-If retention simulation using the live DB CLV threshold."""
    customer = _get_customer_or_404(db, customer_id)
    clv_threshold = get_live_clv_threshold(db)
    return simulate_customer(customer, payload, clv_threshold)
