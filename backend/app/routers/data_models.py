"""CSV batch upload ingestion, job history, and model evaluation metrics routes."""

import json
from pathlib import Path

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db
from app.ml.pipeline import (
    MAX_UPLOAD_BYTES,
    CSVValidationError,
    run_batch_upload_pipeline,
)
from app.models import UploadJob
from app.schemas import UploadJobResponse

router = APIRouter(prefix="/api", tags=["data-models"])


@router.post("/upload", response_model=UploadJobResponse)
async def upload_invoices_csv(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
) -> UploadJobResponse:
    """Ingest a raw invoice CSV, clean rows, score RFM+, and upsert predictions."""
    filename = Path(file.filename or "upload.csv").name
    if not filename.lower().endswith(".csv"):
        raise HTTPException(
            status_code=400,
            detail="Only .csv files are supported for transaction uploads.",
        )

    content = await file.read()
    if len(content) == 0:
        raise HTTPException(status_code=400, detail="Uploaded CSV file is empty.")
    if len(content) > MAX_UPLOAD_BYTES:
        raise HTTPException(
            status_code=413,
            detail="Uploaded file exceeds the 150 MB size limit.",
        )

    job = UploadJob(filename=filename, status="processing")
    db.add(job)
    db.commit()
    db.refresh(job)

    try:
        completed_job = run_batch_upload_pipeline(db, job, content)
        return UploadJobResponse.model_validate(completed_job)
    except CSVValidationError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=f"Batch upload processing failed: {type(exc).__name__}",
        ) from exc


@router.get("/jobs", response_model=list[UploadJobResponse])
def list_upload_jobs(db: Session = Depends(get_db)) -> list[UploadJobResponse]:
    """Return the 20 most recent CSV batch upload jobs."""
    jobs = (
        db.execute(
            select(UploadJob).order_by(UploadJob.created_at.desc()).limit(20)
        )
        .scalars()
        .all()
    )
    return [UploadJobResponse.model_validate(j) for j in jobs]


@router.get("/models/metrics")
def get_model_metrics() -> dict:
    """Read and return evaluation benchmarks directly from artifacts/metrics.json."""
    metrics_path = settings.ARTIFACTS_DIR / "metrics.json"
    if not metrics_path.exists():
        raise HTTPException(
            status_code=500,
            detail=f"Model metrics artifact not found at {metrics_path}",
        )
    try:
        with metrics_path.open("r", encoding="utf-8") as fp:
            data = json.load(fp)
    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=f"Failed to parse model metrics artifact: {exc}",
        ) from exc
    return data
