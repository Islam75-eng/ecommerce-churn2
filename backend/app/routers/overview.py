"""Executive overview metrics, segment summaries, scatter sample, and top VIPs."""

from fastapi import APIRouter, Depends
from sqlalchemy import select, text
from sqlalchemy.orm import Session

from app.cache import CACHE_KEY_CLV_THRESHOLD, CACHE_KEY_OVERVIEW, app_cache
from app.database import get_read_db
from app.ml.segmentation import (
    CHURN_THRESHOLD,
    CLV_FALLBACK,
    CLV_MIN_FLOOR,
    SEGMENT_ORDER,
    SEGMENT_VIPS_AT_RISK,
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
def get_overview(db: Session = Depends(get_read_db)) -> OverviewResponse:
    """Return executive KPIs, 4-quadrant breakdown, scatter sample, and top 5 VIPs at risk."""
    hit, cached = app_cache.get(CACHE_KEY_OVERVIEW)
    if hit:
        return cached

    summary_sql = text(
        """
        WITH kpi_agg AS (
            SELECT
                COUNT(customer_id) AS total_customers,
                COALESCE(SUM(CASE WHEN churn_probability >= :churn_threshold THEN 1 ELSE 0 END), 0) AS high_risk_count,
                COALESCE(AVG(churn_probability), 0.0) AS avg_churn_prob,
                COALESCE(SUM(predicted_clv), 0.0) AS total_predicted_clv,
                COALESCE(SUM(revenue_at_risk), 0.0) AS total_revenue_at_risk,
                COALESCE(SUM(CASE WHEN churn_probability >= :churn_threshold THEN predicted_clv ELSE 0.0 END), 0.0) AS high_risk_clv_exposure,
                PERCENTILE_CONT(0.75) WITHIN GROUP (ORDER BY predicted_clv) AS p75_clv
            FROM customer_predictions
        ),
        seg_agg AS (
            SELECT
                segment,
                COUNT(customer_id) AS customer_count,
                COALESCE(SUM(predicted_clv), 0.0) AS total_clv,
                COALESCE(SUM(revenue_at_risk), 0.0) AS revenue_at_risk,
                COALESCE(AVG(churn_probability), 0.0) AS avg_churn_prob
            FROM customer_predictions
            GROUP BY segment
        )
        SELECT
            'kpi' AS row_type,
            NULL::text AS segment,
            total_customers,
            high_risk_count,
            avg_churn_prob,
            total_predicted_clv,
            total_revenue_at_risk,
            high_risk_clv_exposure,
            p75_clv
        FROM kpi_agg
        UNION ALL
        SELECT
            'segment' AS row_type,
            segment,
            customer_count AS total_customers,
            NULL::bigint AS high_risk_count,
            avg_churn_prob,
            total_clv AS total_predicted_clv,
            revenue_at_risk AS total_revenue_at_risk,
            NULL::double precision AS high_risk_clv_exposure,
            NULL::double precision AS p75_clv
        FROM seg_agg
        """
    )
    summary_rows = db.execute(
        summary_sql, {"churn_threshold": CHURN_THRESHOLD}
    ).all()
    kpi_row = next(row for row in summary_rows if row.row_type == "kpi")
    seg_rows = {
        row.segment: row for row in summary_rows if row.row_type == "segment"
    }

    total_customers = int(kpi_row.total_customers or 0)
    high_risk_count = int(kpi_row.high_risk_count or 0)
    churn_risk_rate = (
        round((high_risk_count / total_customers) * 100.0, 2)
        if total_customers > 0
        else 0.0
    )
    avg_churn_probability = round(float(kpi_row.avg_churn_prob or 0.0) * 100.0, 2)
    live_clv = (
        CLV_FALLBACK
        if kpi_row.p75_clv is None
        else max(CLV_MIN_FLOOR, float(kpi_row.p75_clv))
    )
    app_cache.set(CACHE_KEY_CLV_THRESHOLD, live_clv)
    clv_threshold = round(live_clv, 2)

    kpis = OverviewKpis(
        total_customers=total_customers,
        high_risk_count=high_risk_count,
        churn_risk_rate=churn_risk_rate,
        avg_churn_probability=avg_churn_probability,
        total_predicted_clv=round(float(kpi_row.total_predicted_clv or 0.0), 2),
        total_revenue_at_risk=round(float(kpi_row.total_revenue_at_risk or 0.0), 2),
        high_risk_clv_exposure=round(float(kpi_row.high_risk_clv_exposure or 0.0), 2),
        clv_threshold=clv_threshold,
    )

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
                    customer_count=int(row.total_customers),
                    total_clv=round(float(row.total_predicted_clv), 2),
                    revenue_at_risk=round(float(row.total_revenue_at_risk), 2),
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

    response = OverviewResponse(
        kpis=kpis,
        segments=segments,
        scatter_sample=scatter_sample,
        top_vips_at_risk=top_vips_at_risk,
    )
    app_cache.set(CACHE_KEY_OVERVIEW, response)
    return response
