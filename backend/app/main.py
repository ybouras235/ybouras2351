"""TabibMa FastAPI Application Entry Point."""
from contextlib import asynccontextmanager
from fastapi import FastAPI, HTTPException
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.trustedhost import TrustedHostMiddleware

from app.config import settings
from app.database import connect_db, disconnect_db
from app.exceptions import (
    http_exception_handler,
    validation_exception_handler,
    general_exception_handler,
)
from app.middleware.rate_limit import RateLimitMiddleware

# Import routers
from app.modules.auth.router import router as auth_router
from app.modules.users.router import router as users_router
from app.modules.consultations.router import router as consultations_router
from app.modules.medications.router import router as medications_router
from app.modules.medical_records.router import router as records_router


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Application startup and shutdown lifecycle."""
    # Startup
    await connect_db()
    print(f"TabibMa API started in {settings.ENVIRONMENT} mode")
    yield
    # Shutdown
    await disconnect_db()
    print("TabibMa API stopped")


app = FastAPI(
    title=settings.APP_NAME,
    version=settings.VERSION,
    description="API de télémédecine pour le Maroc — Français | عربي | الدارجة المغربية",
    docs_url="/docs" if not settings.is_production else None,
    redoc_url="/redoc" if not settings.is_production else None,
    openapi_url="/openapi.json" if not settings.is_production else None,
    lifespan=lifespan,
)

# ─── Middleware ────────────────────────────────────────────────────────────────

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.add_middleware(RateLimitMiddleware)

# ─── Exception handlers ────────────────────────────────────────────────────────

app.add_exception_handler(HTTPException, http_exception_handler)
app.add_exception_handler(RequestValidationError, validation_exception_handler)
app.add_exception_handler(Exception, general_exception_handler)

# ─── Routers ──────────────────────────────────────────────────────────────────

API_PREFIX = "/api/v1"

app.include_router(auth_router, prefix=f"{API_PREFIX}/auth", tags=["Authentication"])
app.include_router(users_router, prefix=f"{API_PREFIX}/users", tags=["Users & Doctors"])
app.include_router(consultations_router, prefix=f"{API_PREFIX}/consultations", tags=["Consultations"])
app.include_router(medications_router, prefix=f"{API_PREFIX}/medications", tags=["Medications"])
app.include_router(records_router, prefix=f"{API_PREFIX}/records", tags=["Medical Records"])


# ─── Health check ─────────────────────────────────────────────────────────────

@app.get("/health", tags=["Health"])
async def health_check():
    return {
        "status": "healthy",
        "app": settings.APP_NAME,
        "version": settings.VERSION,
        "environment": settings.ENVIRONMENT,
    }


@app.get("/", tags=["Root"])
async def root():
    return {
        "app": settings.APP_NAME,
        "version": settings.VERSION,
        "docs": "/docs",
    }
