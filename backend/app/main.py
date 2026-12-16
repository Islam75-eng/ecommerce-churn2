"""FastAPI application entry point with ML lifespan loader and CORS setup."""

from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db
from app.ml.loader import get_models, load_artifacts
from app.models import CustomerRFM
from app.routers import customers, data_models, overview
from app.schemas import HealthResponse, ModelMetadata


@asynccontextmanager
async def lifespan(_app: FastAPI):
    """Pre-load ML models and SHAP TreeExplainer once on startup."""
    load_artifacts()
    yield


app = FastAPI(
    title="RetentionIQ — E-Commerce Churn & CLV API",
    version="1.0.0",
    description="Customer Retention & Revenue Intelligence Platform API",
    lifespan=lifespan,
)

allow_origins = settings.cors_origins
app.add_middleware(
    CORSMiddleware,
    allow_origins=allow_origins,
    allow_credentials=("*" not in allow_origins),
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(overview.router)
app.include_router(customers.router)
app.include_router(data_models.router)


@app.get("/")
def root() -> dict[str, str]:
    """Basic service info endpoint."""
    return {
        "service": "RetentionIQ API",
        "status": "ok",
        "docs": "/docs",
        "health": "/api/health",
    }


@app.get("/api/health", response_model=HealthResponse)
def health_check(db: Session = Depends(get_db)):
    """Verify database connectivity and report loaded ML artifact metadata."""
    models = get_models()
    meta = ModelMetadata(**models.metadata())
    try:
        total_customers = int(
            db.execute(select(func.count(CustomerRFM.customer_id))).scalar_one()
        )
    except Exception:
        return JSONResponse(
            status_code=503,
            content=HealthResponse(
                status="unhealthy",
                database="disconnected",
                models=meta,
                total_customers=0,
            ).model_dump(),
        )

    return HealthResponse(
        status="healthy",
        database="connected",
        models=meta,
        total_customers=total_customers,
    )
