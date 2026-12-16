"""Executive overview metrics, segment summaries, scatter sample, and top VIPs."""

from fastapi import APIRouter, Depends
from sqlalchemy import case, func, select, text
from sqlalchemy.orm import Session

from app.database import get_db
from app.ml.segmentation import (
    CHURN_THRESHOLD,
    SEGMENT_ORDER,
    SEGMENT_VIPS_AT_RISK,
    get_live_clv_threshold,
)
from app.models import CustomerPrediction, CustomerRFM
from app.schemas import (
    OverviewKpis,
    OverviewResponse,
    ScatterPoint,
    SegmentSummary,
    TopVipItem,
)

router = APIRouter(prefix="/api", tags=["overview"])


@router.get("/overview", response_model=OverviewResponse)
def get_overview(db: Session = Depends(get_db)) -> OverviewResponse:
    """Return executive KPIs, 4-quadrant breakdown, scatter sample, and top 5 VIPs at risk."""
    agg_stmt = select(
        func.count(CustomerPrediction.customer_id).label("total_customers"),
        func.coalesce(
            func.sum(
                case(
                    (CustomerPrediction.churn_probability >= CHURN_THRESHOLD, 1),
                    else_=0,
                )
            ),
            0,
        ).label("high_risk_count"),
        func.coalesce(func.avg(CustomerPrediction.churn_probability), 0.0).label(
            "avg_churn_prob"
        ),
        func.coalesce(func.sum(CustomerPrediction.predicted_clv), 0.0).label(
            "total_predicted_clv"
        ),
        func.coalesce(func.sum(CustomerPrediction.revenue_at_risk), 0.0).label(
            "total_revenue_at_risk"
        ),
        func.coalesce(
            func.sum(
                case(
                    (
                        CustomerPrediction.churn_probability >= CHURN_THRESHOLD,
                        CustomerPrediction.predicted_clv,
                    ),
                    else_=0.0,
                )
            ),
            0.0,
        ).label("high_risk_clv_exposure"),
    )
    agg = db.execute(agg_stmt).one()

    total_customers = int(agg.total_customers or 0)
    high_risk_count = int(agg.high_risk_count or 0)
    churn_risk_rate = (
        round((high_risk_count / total_customers) * 100.0, 2)
        if total_customers > 0
        else 0.0
    )
    avg_churn_probability = round(float(agg.avg_churn_prob or 0.0) * 100.0, 2)
    clv_threshold = round(get_live_clv_threshold(db), 2)

    kpis = OverviewKpis(
        total_customers=total_customers,
        high_risk_count=high_risk_count,
        churn_risk_rate=churn_risk_rate,
        avg_churn_probability=avg_churn_probability,
        total_predicted_clv=round(float(agg.total_predicted_clv or 0.0), 2),
        total_revenue_at_risk=round(float(agg.total_revenue_at_risk or 0.0), 2),
        high_risk_clv_exposure=round(float(agg.high_risk_clv_exposure or 0.0), 2),
        clv_threshold=clv_threshold,
    )

    seg_stmt = select(
        CustomerPrediction.segment,
        func.count(CustomerPrediction.customer_id).label("customer_count"),
        func.coalesce(func.sum(CustomerPrediction.predicted_clv), 0.0).label(
            "total_clv"
        ),
        func.coalesce(func.sum(CustomerPrediction.revenue_at_risk), 0.0).label(
            "revenue_at_risk"
        ),
        func.coalesce(func.avg(CustomerPrediction.churn_probability), 0.0).label(
            "avg_churn_prob"
        ),
    ).group_by(CustomerPrediction.segment)

    seg_rows = {row.segment: row for row in db.execute(seg_stmt).all()}
    segments: list[SegmentSummary] = []
    for seg_name in SEGMENT_ORDER:
        row = seg_rows.get(seg_name)
        if row is None:
            segments.append(
                SegmentSummary(
                    segment=seg_name,
                    customer_count=0,
                    total_clv=0.0,
                    revenue_at_risk=0.0,
                    avg_churn_probability=0.0,
                )
            )
        else:
            segments.append(
                SegmentSummary(
                    segment=seg_name,
                    customer_count=int(row.customer_count),
                    total_clv=round(float(row.total_clv), 2),
                    revenue_at_risk=round(float(row.revenue_at_risk), 2),
                    avg_churn_probability=round(float(row.avg_churn_prob) * 100.0, 2),
                )
            )

    scatter_sql = text(
        """
        WITH ranked AS (
            SELECT
                customer_id,
                churn_probability,
                predicted_clv,
                segment,
                ROW_NUMBER() OVER (
                    PARTITION BY segment
                    ORDER BY revenue_at_risk DESC, customer_id ASC
                ) AS top_rn,
                ROW_NUMBER() OVER (
                    PARTITION BY segment
                    ORDER BY md5(customer_id)
                ) AS spread_rn
            FROM customer_predictions
        )
        SELECT customer_id, churn_probability, predicted_clv, segment
        FROM ranked
        WHERE top_rn <= 25 OR spread_rn <= 65
        ORDER BY (top_rn <= 25) DESC, spread_rn ASC
        LIMIT 350
        """
    )
    scatter_rows = db.execute(scatter_sql).all()
    scatter_sample = [
        ScatterPoint(
            customer_id=str(row.customer_id),
            churn_probability=round(float(row.churn_probability), 4),
            predicted_clv=round(float(row.predicted_clv), 2),
            segment=str(row.segment),
        )
        for row in scatter_rows
    ]

    vip_stmt = (
        select(
            CustomerPrediction.customer_id,
            CustomerPrediction.churn_probability,
            CustomerPrediction.predicted_clv,
            CustomerPrediction.revenue_at_risk,
            CustomerRFM.recency,
            CustomerRFM.frequency,
            CustomerPrediction.recommended_action,
        )
        .join(CustomerRFM, CustomerRFM.customer_id == CustomerPrediction.customer_id)
        .where(CustomerPrediction.segment == SEGMENT_VIPS_AT_RISK)
        .order_by(CustomerPrediction.revenue_at_risk.desc())
        .limit(5)
    )
    vip_rows = db.execute(vip_stmt).all()
    top_vips_at_risk = [
        TopVipItem(
            customer_id=str(row.customer_id),
            churn_probability=round(float(row.churn_probability), 4),
            predicted_clv=round(float(row.predicted_clv), 2),
            revenue_at_risk=round(float(row.revenue_at_risk), 2),
            recency=round(float(row.recency), 2),
            frequency=int(row.frequency),
            recommended_action=str(row.recommended_action),
        )
        for row in vip_rows
    ]

    return OverviewResponse(
        kpis=kpis,
        segments=segments,
        scatter_sample=scatter_sample,
        top_vips_at_risk=top_vips_at_risk,
    )
