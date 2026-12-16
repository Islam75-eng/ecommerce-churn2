"""Application configuration loaded from environment variables."""

from pathlib import Path

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Runtime settings for the RetentionIQ FastAPI service."""

    DATABASE_URL: str
    ALLOWED_ORIGINS: str = "*"
    ARTIFACTS_DIR: Path = Path(__file__).resolve().parent.parent / "artifacts"

    model_config = SettingsConfigDict(
        env_file=Path(__file__).resolve().parent.parent / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @field_validator("DATABASE_URL")
    @classmethod
    def normalize_database_url(cls, value: str) -> str:
        """Strip whitespace and normalize postgres:// scheme for SQLAlchemy 2.0."""
        cleaned = value.strip()
        if cleaned.startswith("postgres://"):
            cleaned = "postgresql://" + cleaned[len("postgres://") :]
        return cleaned

    @property
    def cors_origins(self) -> list[str]:
        """Parse comma-separated CORS origins into a non-empty list."""
        origins = [item.strip() for item in self.ALLOWED_ORIGINS.split(",") if item.strip()]
        return origins or ["*"]


settings = Settings()
