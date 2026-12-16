"""Raw invoice CSV cleaner, RFM+ feature engineer, batch scorer, and DB upserter."""

import io
import re
from datetime import datetime, timezone

import numpy as np
import pandas as pd
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.orm import Session

from app.cache import invalidate_all_caches
from app.ml.loader import DEFAULT_FEATURES, get_models
from app.ml.segmentation import (
    CHURN_THRESHOLD,
    assign_segments_vectorized,
    compute_batch_clv_threshold,
    get_live_clv_threshold,
    recompute_all_segments,
)
from app.models import (
    CustomerPrediction,
    CustomerRFM,
    PredictionHistory,
    UploadJob,
)

CHUNK_SIZE = 500
MAX_UPLOAD_BYTES = 150 * 1024 * 1024  # 150 MB safety cap

ADMIN_STOCK_CODES: set[str] = {
    "POST",
    "D",
    "M",
    "BANK CHARGES",
    "PADS",
    "DOT",
    "CRUK",
    "ADJUST",
    "ADJUST2",
    "TEST001",
    "TEST002",
    "AMAZONFEE",
    "S",
    "B",
}

COLUMN_ALIASES: dict[str, set[str]] = {
    "invoice": {"invoice", "invoiceno"},
    "stock_code": {"stockcode"},
    "quantity": {"quantity"},
    "invoice_date": {"invoicedate"},
    "price": {"price", "unitprice"},
    "customer_id": {"customer id", "customerid", "customer_id"},
}

REQUIRED_DISPLAY_NAMES: dict[str, str] = {
    "invoice": "Invoice / InvoiceNo",
    "stock_code": "StockCode",
    "quantity": "Quantity",
    "invoice_date": "InvoiceDate",
    "price": "Price / UnitPrice",
    "customer_id": "Customer ID / CustomerID",
}


class CSVValidationError(ValueError):
    """Raised when an uploaded CSV is unreadable, missing columns, or yields no valid rows."""


def _read_csv_with_fallback(content: bytes) -> pd.DataFrame:
    """Read CSV bytes trying UTF-8 first, then ISO-8859-1."""
    last_err: Exception | None = None
    for encoding in ("utf-8", "ISO-8859-1"):
        try:
            return pd.read_csv(
                io.BytesIO(content),
                encoding=encoding,
                dtype=str,
                keep_default_na=True,
                low_memory=False,
            )
        except UnicodeDecodeError as exc:
            last_err = exc
            continue
        except Exception as exc:
            raise CSVValidationError(f"Failed to parse CSV file: {exc}") from exc
    raise CSVValidationError(f"Unable to decode CSV file as UTF-8 or ISO-8859-1: {last_err}")


def _map_columns(df: pd.DataFrame) -> pd.DataFrame:
    """Map case-insensitive CSV headers to canonical internal column names."""
    rename_map: dict[str, str] = {}
    found_canonical: set[str] = set()

    for raw_col in df.columns:
        normalized = str(raw_col).strip().lower()
        for canonical, aliases in COLUMN_ALIASES.items():
            if normalized in aliases and canonical not in found_canonical:
                rename_map[raw_col] = canonical
                found_canonical.add(canonical)
                break

    missing = [
        REQUIRED_DISPLAY_NAMES[key]
        for key in COLUMN_ALIASES
        if key not in found_canonical
    ]
    if missing:
        raise CSVValidationError(
            f"Missing required column(s): {', '.join(missing)}. "
            "Expected: Invoice, StockCode, Quantity, InvoiceDate, Price, Customer ID."
        )

    mapped = df.rename(columns=rename_map)
    return mapped[list(COLUMN_ALIASES.keys())].copy()


def _normalize_customer_id(series: pd.Series) -> pd.Series:
    """Normalize customer ID strings and strip trailing '.0' from float-formatted IDs."""
    cleaned = series.astype(str).str.strip()
    cleaned = cleaned.replace({"": np.nan, "nan": np.nan, "None": np.nan, "null": np.nan, "NaN": np.nan})
    return cleaned.str.replace(r"\.0+$", "", regex=True)


def parse_and_clean_csv(content: bytes) -> tuple[pd.DataFrame, int]:
    """Parse raw invoice CSV bytes and apply deterministic cleaning rules."""
    raw_df = _read_csv_with_fallback(content)
    raw_rows = int(len(raw_df))
    if raw_rows == 0:
        raise CSVValidationError("Uploaded CSV contains no transaction rows.")

    df = _map_columns(raw_df)

    # 1. Drop missing Customer IDs and normalize
    df = df.dropna(subset=["customer_id"]).copy()
    df["customer_id"] = _normalize_customer_id(df["customer_id"])
    df = df.dropna(subset=["customer_id"])

    # 2. Parse InvoiceDate and drop invalid dates
    df["invoice_date"] = pd.to_datetime(df["invoice_date"], errors="coerce")
    df = df.dropna(subset=["invoice_date"])

    # 3. Exclude cancelled invoices starting with C/c
    df = df.dropna(subset=["invoice", "stock_code"]).copy()
    df["invoice"] = df["invoice"].astype(str).str.strip()
    df = df[(df["invoice"] != "") & (~df["invoice"].str.upper().str.startswith("C"))]

    # 4. Exclude administrative / non-product StockCodes
    df["stock_code"] = df["stock_code"].astype(str).str.strip()
    df = df[(df["stock_code"] != "") & (~df["stock_code"].str.upper().isin(ADMIN_STOCK_CODES))]

    # 5. Coerce numeric Quantity & Price and keep strictly positive values
    df["quantity"] = pd.to_numeric(df["quantity"], errors="coerce")
    df["price"] = pd.to_numeric(df["price"], errors="coerce")
    df = df.dropna(subset=["quantity", "price"])
    df = df[(df["quantity"] > 0) & (df["price"] > 0)]

    # 6. Drop exact duplicate rows
    df = df.drop_duplicates().copy()

    if len(df) == 0:
        raise CSVValidationError(
            "No valid transactions remained after cleaning cancelled invoices, "
            "administrative stock codes, missing customer IDs, and non-positive values."
        )

    # 7. Compute TotalPrice and trim extreme 99.9th-percentile outliers for large batches
    df["total_price"] = df["quantity"] * df["price"]
    if len(df) > 1000:
        threshold = float(df["total_price"].quantile(0.999))
        df = df[df["total_price"] <= threshold].copy()

    if len(df) == 0:
        raise CSVValidationError("No valid transactions remained after outlier filtering.")

    return df.reset_index(drop=True), raw_rows


def aggregate_rfm(cleaned_df: pd.DataFrame) -> pd.DataFrame:
    """Aggregate cleaned transactions into customer-level RFM+ features."""
    snapshot_date = cleaned_df["invoice_date"].max() + pd.Timedelta(days=1)

    grouped = (
        cleaned_df.groupby("customer_id", as_index=False)
        .agg(
            last_purchase=("invoice_date", "max"),
            first_purchase=("invoice_date", "min"),
            Frequency=("invoice", "nunique"),
            Monetary=("total_price", "sum"),
            TotalItems=("quantity", "sum"),
            UniqueProducts=("stock_code", "nunique"),
        )
    )

    grouped["Recency"] = (
        (snapshot_date - grouped["last_purchase"]).dt.total_seconds() / 86400.0
    ).round(2)
    grouped["Tenure"] = (
        (snapshot_date - grouped["first_purchase"]).dt.total_seconds() / 86400.0
    ).round(2)
    grouped["Frequency"] = grouped["Frequency"].round().astype(int)
    grouped["Monetary"] = grouped["Monetary"].astype(float)
    grouped["TotalItems"] = grouped["TotalItems"].round().astype(int)
    grouped["UniqueProducts"] = grouped["UniqueProducts"].round().astype(int)
    grouped["AvgOrderValue"] = np.where(
        grouped["Frequency"] > 0,
        grouped["Monetary"] / grouped["Frequency"],
        0.0,
    ).astype(float)

    return grouped[["customer_id", *DEFAULT_FEATURES]].reset_index(drop=True)


def _chunked(rows: list[dict], size: int):
    for idx in range(0, len(rows), size):
        yield rows[idx : idx + size]


def run_batch_upload_pipeline(db: Session, job: UploadJob, content: bytes) -> UploadJob:
    """Clean CSV, compute RFM+, score Churn/CLV, upsert to DB, and record history."""
    try:
        cleaned_df, raw_rows = parse_and_clean_csv(content)
        rfm_df = aggregate_rfm(cleaned_df)
        cleaned_rows = int(len(cleaned_df))
        customers_scored = int(len(rfm_df))

        models = get_models()
        feature_df = rfm_df[DEFAULT_FEATURES]
        churn_probs = models.predict_churn(feature_df)
        pred_clvs = models.predict_clv(feature_df)

        if np.isnan(churn_probs).any() or np.isnan(pred_clvs).any():
            raise RuntimeError("Model inference produced NaN values.")

        # Determine initial threshold from existing DB if populated, else batch
        has_existing = db.execute(
            select(CustomerPrediction.customer_id).limit(1)
        ).scalar_one_or_none()
        clv_threshold = (
            get_live_clv_threshold(db, use_cache=False)
            if has_existing is not None
            else compute_batch_clv_threshold(pred_clvs)
        )
        segments, actions = assign_segments_vectorized(churn_probs, pred_clvs, clv_threshold)

        now = datetime.now(timezone.utc)
        rfm_rows: list[dict] = []
        pred_rows: list[dict] = []
        scored_cids: list[str] = []

        for idx, row in enumerate(rfm_df.itertuples(index=False)):
            cid = str(row.customer_id)
            scored_cids.append(cid)
            churn_p = float(churn_probs[idx])
            clv = float(pred_clvs[idx])
            risk = float(clv * churn_p)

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
                    "segment": segments[idx],
                    "recommended_action": actions[idx],
                    "last_job_id": job.id,
                    "scored_at": now,
                }
            )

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

        # Keep all active customer segments aligned with the updated live P75 threshold
        recompute_all_segments(db)

        # Query updated segments for the uploaded customers to keep history accurate
        updated_map: dict[str, tuple[float, float, str]] = {}
        for cid_chunk in _chunked(scored_cids, CHUNK_SIZE):
            rows = db.execute(
                select(
                    CustomerPrediction.customer_id,
                    CustomerPrediction.churn_probability,
                    CustomerPrediction.predicted_clv,
                    CustomerPrediction.segment,
                ).where(CustomerPrediction.customer_id.in_(cid_chunk))
            ).all()
            for cid_val, cp_val, clv_val, seg_val in rows:
                updated_map[cid_val] = (float(cp_val), float(clv_val), str(seg_val))

        history_rows = [
            {
                "customer_id": cid,
                "job_id": job.id,
                "churn_probability": updated_map[cid][0],
                "predicted_clv": updated_map[cid][1],
                "segment": updated_map[cid][2],
                "recorded_at": now,
            }
            for cid in scored_cids
            if cid in updated_map
        ]
        for chunk in _chunked(history_rows, CHUNK_SIZE):
            db.execute(pg_insert(PredictionHistory).values(chunk))

        job.status = "completed"
        job.raw_rows = raw_rows
        job.cleaned_rows = cleaned_rows
        job.customers_scored = customers_scored
        job.error_message = None
        job.completed_at = datetime.now(timezone.utc)
        db.commit()
        db.refresh(job)
        invalidate_all_caches()
        return job

    except CSVValidationError as exc:
        db.rollback()
        persisted_job = db.get(UploadJob, job.id)
        if persisted_job is not None:
            persisted_job.status = "failed"
            persisted_job.error_message = str(exc)
            persisted_job.completed_at = datetime.now(timezone.utc)
            db.commit()
        raise
    except Exception as exc:
        db.rollback()
        persisted_job = db.get(UploadJob, job.id)
        if persisted_job is not None:
            persisted_job.status = "failed"
            persisted_job.error_message = f"Batch scoring failed: {type(exc).__name__}"
            persisted_job.completed_at = datetime.now(timezone.utc)
            db.commit()
        raise
