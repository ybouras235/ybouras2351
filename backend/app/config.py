from typing import List, Optional
from pydantic_settings import BaseSettings, SettingsConfigDict
from pydantic import AnyUrl, field_validator
import secrets


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    # App
    APP_NAME: str = "TabibMa API"
    VERSION: str = "1.0.0"
    ENVIRONMENT: str = "development"
    DEBUG: bool = False

    # Security
    SECRET_KEY: str = secrets.token_urlsafe(32)
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 15
    REFRESH_TOKEN_EXPIRE_DAYS: int = 30
    ENCRYPTION_KEY: str = ""  # Fernet key for TOTP secrets

    # CORS
    CORS_ORIGINS: str = "http://localhost:19006,http://localhost:3000"

    @property
    def cors_origins_list(self) -> List[str]:
        return [o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip()]

    # PostgreSQL
    DATABASE_URL: str = "postgresql+asyncpg://tabibma:tabibma_dev@localhost:5432/tabibma_db"

    # MongoDB
    MONGODB_URL: str = "mongodb://localhost:27017/tabibma_logs"
    MONGODB_DB_NAME: str = "tabibma_logs"

    # Redis
    REDIS_URL: str = "redis://localhost:6379/0"

    # Twilio (SMS OTP)
    TWILIO_ACCOUNT_SID: Optional[str] = None
    TWILIO_AUTH_TOKEN: Optional[str] = None
    TWILIO_FROM_NUMBER: Optional[str] = None

    # Firebase Cloud Messaging
    FCM_SERVER_KEY: Optional[str] = None
    FIREBASE_CREDENTIALS_PATH: Optional[str] = None

    # MinIO / S3
    MINIO_ENDPOINT: str = "localhost:9000"
    MINIO_ACCESS_KEY: str = "minioadmin"
    MINIO_SECRET_KEY: str = "minioadmin"
    MINIO_BUCKET_NAME: str = "tabibma-medical-files"
    MINIO_SECURE: bool = False

    # Rate limiting
    RATE_LIMIT_LOGIN_MAX: int = 5
    RATE_LIMIT_LOGIN_WINDOW: int = 300  # seconds
    RATE_LIMIT_OTP_MAX: int = 3
    RATE_LIMIT_OTP_WINDOW: int = 3600  # seconds

    @property
    def is_production(self) -> bool:
        return self.ENVIRONMENT == "production"


settings = Settings()
