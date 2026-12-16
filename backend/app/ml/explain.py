"""On-demand SHAP TreeExplainer attribution and What-If retention simulator."""

import numpy as np
import pandas as pd

from app.ml.loader import DEFAULT_FEATURES, get_models
from app.ml.segmentation import classify_customer
from app.models import CustomerRFM
from app.schemas import (
    ShapContribution,
    ShapResponse,
    SimulateDeltas,
    SimulateRequest,
    SimulateResponse,
    SimulateState,
)

FEATURE_LABELS: dict[str, str] = {
    "Recency": "Days Since Last Purchase",
    "Tenure": "Customer Tenure (Days)",
    "Frequency": "Total Orders",
    "Monetary": "Total Historical Spend (£)",
    "TotalItems": "Total Units Purchased",
    "UniqueProducts": "Unique Products Bought",
    "AvgOrderValue": "Average Order Value (£)",
}


def _customer_to_feature_dict(customer: CustomerRFM) -> dict[str, float | int]:
    """Extract the 7 ordered model features from a CustomerRFM ORM instance."""
    return {
        "Recency": float(customer.recency),
        "Tenure": float(customer.tenure),
        "Frequency": int(customer.frequency),
        "Monetary": float(customer.monetary),
        "TotalItems": int(customer.total_items),
        "UniqueProducts": int(customer.unique_products),
        "AvgOrderValue": float(customer.avg_order_value),
    }


def _extract_shap_vector(raw_shap: object) -> np.ndarray:
    """Normalize SHAP output across versions/shapes into a 1D vector for class 1."""
    if isinstance(raw_shap, list):
        target = raw_shap[1] if len(raw_shap) >= 2 else raw_shap[0]
        arr = np.asarray(target, dtype=float)
        return arr[0] if arr.ndim >= 2 else arr.ravel()

    arr = np.asarray(raw_shap, dtype=float)
    if arr.ndim == 3:
        class_idx = 1 if arr.shape[2] >= 2 else 0
        return arr[0, :, class_idx]
    if arr.ndim == 2:
        return arr[0]
    return arr.ravel()


def _extract_base_value(expected_value: object) -> float:
    """Normalize explainer.expected_value into a scalar float for class 1."""
    if isinstance(expected_value, (list, tuple, np.ndarray)):
        arr = np.asarray(expected_value, dtype=float).ravel()
        if arr.size >= 2:
            return float(arr[1])
        return float(arr[0])
    return float(expected_value)


def compute_shap_explanation(customer: CustomerRFM) -> ShapResponse:
    """Compute live SHAP feature attributions for a single customer."""
    models = get_models()
    features = _customer_to_feature_dict(customer)
    X_row = pd.DataFrame([features], columns=DEFAULT_FEATURES)

    raw_shap = models.explainer.shap_values(X_row[models.shap_features])
    shap_vals = _extract_shap_vector(raw_shap)
    base_val = _extract_base_value(models.explainer.expected_value)
    shap_prob = float(models.predict_shap_proba(X_row)[0])

    contributions: list[ShapContribution] = []
    for feat, val in zip(models.shap_features, shap_vals):
        sv = float(val)
        if sv > 0.0:
            direction = "increases_risk"
        elif sv < 0.0:
            direction = "decreases_risk"
        else:
            direction = "neutral"

        contributions.append(
            ShapContribution(
                feature=feat,
                label=FEATURE_LABELS.get(feat, feat),
                value=float(features[feat]),
                shap_value=round(sv, 6),
                direction=direction,
            )
        )

    contributions.sort(key=lambda item: abs(item.shap_value), reverse=True)

    return ShapResponse(
        customer_id=customer.customer_id,
        base_value=round(base_val, 6),
        shap_probability=round(shap_prob, 6),
        contributions=contributions,
    )


def simulate_customer(
    customer: CustomerRFM, req: SimulateRequest, clv_threshold: float
) -> SimulateResponse:
    """Run live What-If inference comparing original vs overridden RFM+ features."""
    models = get_models()
    orig_features = _customer_to_feature_dict(customer)
    sim_features: dict[str, float | int] = dict(orig_features)

    override_map = {
        "Recency": req.recency,
        "Tenure": req.tenure,
        "Frequency": req.frequency,
        "Monetary": req.monetary,
        "TotalItems": req.total_items,
        "UniqueProducts": req.unique_products,
        "AvgOrderValue": req.avg_order_value,
    }
    for feat_name, override_val in override_map.items():
        if override_val is not None:
            sim_features[feat_name] = override_val

    batch_df = pd.DataFrame([orig_features, sim_features], columns=DEFAULT_FEATURES)
    churn_probs = models.predict_churn(batch_df)
    pred_clvs = models.predict_clv(batch_df)

    orig_churn = float(churn_probs[0])
    orig_clv = float(pred_clvs[0])
    orig_risk = float(orig_clv * orig_churn)
    orig_segment, _ = classify_customer(orig_churn, orig_clv, clv_threshold)

    sim_churn = float(churn_probs[1])
    sim_clv = float(pred_clvs[1])
    sim_risk = float(sim_clv * sim_churn)
    sim_segment, _ = classify_customer(sim_churn, sim_clv, clv_threshold)

    return SimulateResponse(
        customer_id=customer.customer_id,
        original=SimulateState(
            features=orig_features,
            churn_probability=round(orig_churn, 6),
            predicted_clv=round(orig_clv, 2),
            revenue_at_risk=round(orig_risk, 2),
            segment=orig_segment,
        ),
        simulated=SimulateState(
            features=sim_features,
            churn_probability=round(sim_churn, 6),
            predicted_clv=round(sim_clv, 2),
            revenue_at_risk=round(sim_risk, 2),
            segment=sim_segment,
        ),
        deltas=SimulateDeltas(
            churn_probability_diff=round(sim_churn - orig_churn, 6),
            predicted_clv_diff=round(sim_clv - orig_clv, 2),
            segment_changed=(orig_segment != sim_segment),
        ),
    )
