"""FastAPI application entry point with ML lifespan loader and CORS setup."""

from contextlib import asynccontextmanager
import logging

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import func, select, text
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_read_db, read_engine
from app.ml.loader import get_models, load_artifacts
from app.models import CustomerRFM
from app.routers import customers, data_models, overview
from app.schemas import HealthResponse, ModelMetadata

logger = logging.getLogger(__name__)


def _prewarm_db_pool(count: int = 2) -> None:
    """Open and verify pooled DB connections at startup so first requests skip TLS/handshake."""
    conns = []
    try:
        for _ in range(count):
            conn = read_engine.connect()
            conns.append(conn)
            conn.execute(text("SELECT 1"))
    except Exception as exc:
        logger.warning("Database pool pre-warm skipped: %s", exc)
    finally:
        for conn in conns:
            try:
                conn.close()
            except Exception:
                pass


@asynccontextmanager
async def lifespan(_app: FastAPI):
    """Pre-load ML models, SHAP TreeExplainer, and warm DB pool connections on startup."""
    load_artifacts()
    _prewarm_db_pool(2)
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
def health_check(db: Session = Depends(get_read_db)):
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
