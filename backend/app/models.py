"""SQLAlchemy 2.0 ORM models matching the PostgreSQL schema."""

import uuid
from datetime import datetime

from sqlalchemy import (
    BigInteger,
    Boolean,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    func,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class UploadJob(Base):
    """Batch CSV ingestion and scoring audit record."""

    __tablename__ = "upload_jobs"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    filename: Mapped[str] = mapped_column(String(255), nullable=False)
    status: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    raw_rows: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    cleaned_rows: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    customers_scored: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    completed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )


class CustomerRFM(Base):
    """Latest aggregated RFM+ behavioral profile per customer."""

    __tablename__ = "customers_rfm"

    customer_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    recency: Mapped[float] = mapped_column(Float(precision=53), nullable=False)
    tenure: Mapped[float] = mapped_column(Float(precision=53), nullable=False)
    frequency: Mapped[int] = mapped_column(Integer, nullable=False)
    monetary: Mapped[float] = mapped_column(Float(precision=53), nullable=False)
    total_items: Mapped[int] = mapped_column(Integer, nullable=False)
    unique_products: Mapped[int] = mapped_column(Integer, nullable=False)
    avg_order_value: Mapped[float] = mapped_column(Float(precision=53), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )

    prediction: Mapped["CustomerPrediction | None"] = relationship(
        back_populates="customer",
        uselist=False,
        cascade="all, delete-orphan",
        passive_deletes=True,
    )


class CustomerPrediction(Base):
    """Latest ML churn/CLV prediction and segment assignment per customer."""

    __tablename__ = "customer_predictions"

    customer_id: Mapped[str] = mapped_column(
        String(64),
        ForeignKey("customers_rfm.customer_id", ondelete="CASCADE"),
        primary_key=True,
    )
    churn_probability: Mapped[float] = mapped_column(
        Float(precision=53), nullable=False, index=True
    )
    predicted_churn: Mapped[bool] = mapped_column(Boolean, nullable=False)
    predicted_clv: Mapped[float] = mapped_column(
        Float(precision=53), nullable=False, index=True
    )
    revenue_at_risk: Mapped[float] = mapped_column(
        Float(precision=53), nullable=False, index=True
    )
    segment: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    recommended_action: Mapped[str] = mapped_column(String(255), nullable=False)
    last_job_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("upload_jobs.id", ondelete="SET NULL"),
        nullable=True,
    )
    scored_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    customer: Mapped[CustomerRFM] = relationship(back_populates="prediction")


class PredictionHistory(Base):
    """Historical audit trail of customer churn, CLV, and segment snapshots."""

    __tablename__ = "prediction_history"
    __table_args__ = (
        Index("ix_prediction_history_customer_recorded", "customer_id", "recorded_at"),
        Index("ix_prediction_history_job_id", "job_id"),
    )

    id: Mapped[int] = mapped_column(
        BigInteger, primary_key=True, autoincrement=True
    )
    customer_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    job_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("upload_jobs.id", ondelete="SET NULL"),
        nullable=True,
    )
    churn_probability: Mapped[float] = mapped_column(Float(precision=53), nullable=False)
    predicted_clv: Mapped[float] = mapped_column(Float(precision=53), nullable=False)
    segment: Mapped[str] = mapped_column(String(64), nullable=False)
    recorded_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
