"""SQLAlchemy 2.0 database engine and session management."""

from collections.abc import Generator

from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.config import settings


def _sqlalchemy_url(database_url: str) -> str:
    """Ensure SQLAlchemy uses the installed psycopg2 driver for postgresql:// URIs."""
    if database_url.startswith("postgresql://"):
        return "postgresql+psycopg2://" + database_url[len("postgresql://") :]
    return database_url


def _build_connect_args(database_url: str) -> dict[str, str]:
    """Require SSL when connecting to Supabase PostgreSQL unless already specified."""
    if "supabase.com" in database_url and "sslmode=" not in database_url:
        return {"sslmode": "require"}
    return {}


engine = create_engine(
    _sqlalchemy_url(settings.DATABASE_URL),
    pool_pre_ping=True,
    pool_recycle=300,
    pool_size=5,
    max_overflow=10,
    connect_args=_build_connect_args(settings.DATABASE_URL),
)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

read_engine = engine.execution_options(isolation_level="AUTOCOMMIT")
ReadSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=read_engine)


class Base(DeclarativeBase):
    """Base declarative class for all ORM models."""


def get_db() -> Generator[Session, None, None]:
    """Provide a transactional SQLAlchemy session per request."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def get_read_db() -> Generator[Session, None, None]:
    """Provide a read-only AUTOCOMMIT SQLAlchemy session sharing the main pool."""
    db = ReadSessionLocal()
    try:
        yield db
    finally:
        db.close()
