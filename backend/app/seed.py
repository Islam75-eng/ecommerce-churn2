"""Idempotent CLI script to create PostgreSQL tables and seed initial RFM+ customers."""

import re
from datetime import datetime, timezone

import numpy as np
import pandas as pd
from sqlalchemy import func, select, text
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.orm import Session

from app.config import settings
from app.database import Base, SessionLocal, engine
from app.ml.loader import DEFAULT_FEATURES, load_artifacts
from app.ml.segmentation import (
    CHURN_THRESHOLD,
    assign_segments_vectorized,
    compute_batch_clv_threshold,
)
from app.models import (
    CustomerPrediction,
    CustomerRFM,
    PredictionHistory,
)

CHUNK_SIZE = 500

FEATURE_ALIASES: dict[str, str] = {
    "recency": "Recency",
    "tenure": "Tenure",
    "frequency": "Frequency",
    "monetary": "Monetary",
    "totalitems": "TotalItems",
    "total_items": "TotalItems",
    "uniqueproducts": "UniqueProducts",
    "unique_products": "UniqueProducts",
    "avgordervalue": "AvgOrderValue",
    "avg_order_value": "AvgOrderValue",
}

CUSTOMER_ID_ALIASES = {"customer id", "customerid", "customer_id"}
INT_FEATURES = {"Frequency", "TotalItems", "UniqueProducts"}
ALL_TABLES = ("upload_jobs", "customers_rfm", "customer_predictions", "prediction_history")


def _normalize_customer_id(value: object) -> str:
    """Convert raw customer ID values into clean strings without trailing .0."""
    text_val = str(value).strip()
    if not text_val or text_val.lower() in {"nan", "none", "null"}:
        return ""
    return re.sub(r"\.0+$", "", text_val)


def _load_rfm_csv() -> pd.DataFrame:
    """Load and normalize backend/artifacts/rfm_data.csv."""
    csv_path = settings.ARTIFACTS_DIR / "rfm_data.csv"
    if not csv_path.exists():
        raise FileNotFoundError(f"Seed CSV not found at {csv_path}")

    df = pd.read_csv(csv_path, encoding="utf-8")
    rename_map: dict[str, str] = {}
    for col in df.columns:
        key = col.strip().lower()
        if key in CUSTOMER_ID_ALIASES:
            rename_map[col] = "customer_id"
        elif key in FEATURE_ALIASES:
            rename_map[col] = FEATURE_ALIASES[key]

    df = df.rename(columns=rename_map)

    required = ["customer_id", *DEFAULT_FEATURES]
    missing = [col for col in required if col not in df.columns]
    if missing:
        raise ValueError(f"Missing required columns in rfm_data.csv: {missing}")

    df = df[required].copy()
    df["customer_id"] = df["customer_id"].map(_normalize_customer_id)
    df = df[df["customer_id"] != ""].drop_duplicates(subset=["customer_id"], keep="last")

    for feat in DEFAULT_FEATURES:
        df[feat] = pd.to_numeric(df[feat], errors="coerce")
        if df[feat].isna().any():
            raise ValueError(f"NaN values detected in feature column '{feat}' of rfm_data.csv")
        if feat in INT_FEATURES:
            df[feat] = df[feat].round().astype(int)
        else:
            df[feat] = df[feat].astype(float)

    return df.reset_index(drop=True)


def _enable_rls(db: Session) -> None:
    """Enable Row Level Security on public tables (without FORCE so owner role retains access)."""
    for table in ALL_TABLES:
        db.execute(text(f"ALTER TABLE public.{table} ENABLE ROW LEVEL SECURITY;"))


def _chunked(rows: list[dict], size: int):
    for idx in range(0, len(rows), size):
        yield rows[idx : idx + size]


def seed_database() -> None:
    """Create tables, score rfm_data.csv, and idempotently upsert all records."""
    Base.metadata.create_all(bind=engine)

    df = _load_rfm_csv()
    models = load_artifacts()

    feature_df = df[DEFAULT_FEATURES]
    churn_probs = models.predict_churn(feature_df)
    pred_clvs = models.predict_clv(feature_df)

    if np.isnan(churn_probs).any() or np.isnan(pred_clvs).any():
        raise RuntimeError("Model inference produced NaN values during seeding.")

    clv_threshold = compute_batch_clv_threshold(pred_clvs)
    segments, actions = assign_segments_vectorized(churn_probs, pred_clvs, clv_threshold)

    now = datetime.now(timezone.utc)

    rfm_rows: list[dict] = []
    pred_rows: list[dict] = []
    history_rows: list[dict] = []

    for idx, row in enumerate(df.itertuples(index=False)):
        cid = str(row.customer_id)
        churn_p = float(churn_probs[idx])
        clv = float(pred_clvs[idx])
        risk = float(clv * churn_p)
        seg = segments[idx]
        act = actions[idx]

        rfm_rows.append(
            {
                "customer_id": cid,
                "recency": float(row.Recency),
                "tenure": float(row.Tenure),
                "frequency": int(row.Frequency),
                "monetary": float(row.Monetary),
                "total_items": int(row.TotalItems),
                "unique_products": int(row.UniqueProducts),
                "avg_order_value": float(row.AvgOrderValue),
                "updated_at": now,
            }
        )
        pred_rows.append(
            {
                "customer_id": cid,
                "churn_probability": churn_p,
                "predicted_churn": bool(churn_p >= CHURN_THRESHOLD),
                "predicted_clv": clv,
                "revenue_at_risk": risk,
                "segment": seg,
                "recommended_action": act,
                "last_job_id": None,
                "scored_at": now,
            }
        )
        history_rows.append(
            {
                "customer_id": cid,
                "job_id": None,
                "churn_probability": churn_p,
                "predicted_clv": clv,
                "segment": seg,
                "recorded_at": now,
            }
        )

    db = SessionLocal()
    try:
        _enable_rls(db)

        for chunk in _chunked(rfm_rows, CHUNK_SIZE):
            stmt = pg_insert(CustomerRFM).values(chunk)
            stmt = stmt.on_conflict_do_update(
                index_elements=[CustomerRFM.customer_id],
                set_={
                    "recency": stmt.excluded.recency,
                    "tenure": stmt.excluded.tenure,
                    "frequency": stmt.excluded.frequency,
                    "monetary": stmt.excluded.monetary,
                    "total_items": stmt.excluded.total_items,
                    "unique_products": stmt.excluded.unique_products,
                    "avg_order_value": stmt.excluded.avg_order_value,
                    "updated_at": stmt.excluded.updated_at,
                },
            )
            db.execute(stmt)

        for chunk in _chunked(pred_rows, CHUNK_SIZE):
            stmt = pg_insert(CustomerPrediction).values(chunk)
            stmt = stmt.on_conflict_do_update(
                index_elements=[CustomerPrediction.customer_id],
                set_={
                    "churn_probability": stmt.excluded.churn_probability,
                    "predicted_churn": stmt.excluded.predicted_churn,
                    "predicted_clv": stmt.excluded.predicted_clv,
                    "revenue_at_risk": stmt.excluded.revenue_at_risk,
                    "segment": stmt.excluded.segment,
                    "recommended_action": stmt.excluded.recommended_action,
                    "last_job_id": stmt.excluded.last_job_id,
                    "scored_at": stmt.excluded.scored_at,
                },
            )
            db.execute(stmt)

        has_history = db.execute(select(PredictionHistory.id).limit(1)).scalar_one_or_none()
        if has_history is None:
            for chunk in _chunked(history_rows, CHUNK_SIZE):
                db.execute(pg_insert(PredictionHistory).values(chunk))

        db.commit()

        rfm_count = db.execute(select(func.count(CustomerRFM.customer_id))).scalar_one()
        pred_count = db.execute(
            select(func.count(CustomerPrediction.customer_id))
        ).scalar_one()
        hist_count = db.execute(select(func.count(PredictionHistory.id))).scalar_one()
        seg_counts = db.execute(
            select(CustomerPrediction.segment, func.count(CustomerPrediction.customer_id))
            .group_by(CustomerPrediction.segment)
            .order_by(CustomerPrediction.segment)
        ).all()

        print(
            f"Seed complete: customers_rfm={rfm_count}, "
            f"customer_predictions={pred_count}, prediction_history={hist_count}, "
            f"clv_threshold=£{clv_threshold:,.2f}"
        )
        for seg_name, cnt in seg_counts:
            print(f"  - {seg_name}: {cnt}")
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


if __name__ == "__main__":
    seed_database()
