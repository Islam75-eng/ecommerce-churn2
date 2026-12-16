"""4-Quadrant Action Matrix segmentation logic and live threshold queries."""

from collections.abc import Sequence

import numpy as np
from sqlalchemy import case, func, select, update
from sqlalchemy.orm import Session

from app.cache import CACHE_KEY_CLV_THRESHOLD, app_cache
from app.models import CustomerPrediction

CHURN_THRESHOLD: float = 0.50
CLV_MIN_FLOOR: float = 250.0
CLV_FALLBACK: float = 500.0

SEGMENT_VIPS_AT_RISK = "VIPs at Risk"
SEGMENT_CHAMPIONS = "Champions"
SEGMENT_LOW_VALUE_AT_RISK = "Low-Value at Risk"
SEGMENT_STABLE_GROWING = "Stable / Growing"

SEGMENT_ORDER: list[str] = [
    SEGMENT_VIPS_AT_RISK,
    SEGMENT_CHAMPIONS,
    SEGMENT_LOW_VALUE_AT_RISK,
    SEGMENT_STABLE_GROWING,
]

SEGMENT_ACTIONS: dict[str, str] = {
    SEGMENT_VIPS_AT_RISK: "Immediate personal outreach & VIP retention offer",
    SEGMENT_CHAMPIONS: "Loyalty perks & premium upsell (no discounts needed)",
    SEGMENT_LOW_VALUE_AT_RISK: "Automated low-cost win-back email sequence",
    SEGMENT_STABLE_GROWING: "Personalized product bundles to lift AvgOrderValue",
}


def compute_batch_clv_threshold(predicted_clvs: np.ndarray | Sequence[float]) -> float:
    """Compute the 75th percentile CLV threshold with a £250 floor (or £500 fallback)."""
    arr = np.asarray(predicted_clvs, dtype=float)
    if arr.size < 2:
        return CLV_FALLBACK
    return max(CLV_MIN_FLOOR, float(np.percentile(arr, 75)))


def get_live_clv_threshold(db: Session, *, use_cache: bool = True) -> float:
    """Query the live 75th percentile of predicted_clv from PostgreSQL."""
    if use_cache:
        hit, cached = app_cache.get(CACHE_KEY_CLV_THRESHOLD)
        if hit:
            return float(cached)

    stmt = select(
        func.percentile_cont(0.75).within_group(CustomerPrediction.predicted_clv)
    )
    p75 = db.execute(stmt).scalar_one_or_none()
    threshold = CLV_FALLBACK if p75 is None else max(CLV_MIN_FLOOR, float(p75))
    if use_cache:
        app_cache.set(CACHE_KEY_CLV_THRESHOLD, threshold)
    return threshold


def classify_customer(
    churn_prob: float, predicted_clv: float, clv_threshold: float
) -> tuple[str, str]:
    """Map a single customer's churn probability and CLV to (segment, action)."""
    high_risk = churn_prob >= CHURN_THRESHOLD
    high_value = predicted_clv >= clv_threshold
    if high_risk and high_value:
        segment = SEGMENT_VIPS_AT_RISK
    elif not high_risk and high_value:
        segment = SEGMENT_CHAMPIONS
    elif high_risk and not high_value:
        segment = SEGMENT_LOW_VALUE_AT_RISK
    else:
        segment = SEGMENT_STABLE_GROWING
    return segment, SEGMENT_ACTIONS[segment]


def assign_segments_vectorized(
    churn_probs: np.ndarray, predicted_clvs: np.ndarray, clv_threshold: float
) -> tuple[list[str], list[str]]:
    """Vectorized segment and recommended action assignment for a batch."""
    segments: list[str] = []
    actions: list[str] = []
    for churn_p, clv in zip(churn_probs, predicted_clvs):
        seg, act = classify_customer(float(churn_p), float(clv), clv_threshold)
        segments.append(seg)
        actions.append(act)
    return segments, actions


def recompute_all_segments(db: Session) -> float:
    """Reclassify all customer_predictions rows using the live DB 75th percentile."""
    clv_threshold = get_live_clv_threshold(db, use_cache=False)

    high_risk = CustomerPrediction.churn_probability >= CHURN_THRESHOLD
    high_value = CustomerPrediction.predicted_clv >= clv_threshold

    segment_expr = case(
        (high_risk & high_value, SEGMENT_VIPS_AT_RISK),
        (~high_risk & high_value, SEGMENT_CHAMPIONS),
        (high_risk & ~high_value, SEGMENT_LOW_VALUE_AT_RISK),
        else_=SEGMENT_STABLE_GROWING,
    )
    action_expr = case(
        (high_risk & high_value, SEGMENT_ACTIONS[SEGMENT_VIPS_AT_RISK]),
        (~high_risk & high_value, SEGMENT_ACTIONS[SEGMENT_CHAMPIONS]),
        (high_risk & ~high_value, SEGMENT_ACTIONS[SEGMENT_LOW_VALUE_AT_RISK]),
        else_=SEGMENT_ACTIONS[SEGMENT_STABLE_GROWING],
    )

    db.execute(
        update(CustomerPrediction).values(
            predicted_churn=high_risk,
            segment=segment_expr,
            recommended_action=action_expr,
        )
    )
    return clv_threshold
