"""Medications API endpoints."""
from typing import Optional
from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.modules.auth.dependencies import get_current_user
from app.modules.auth.schemas import TokenPayload
from app.modules.medications import service
from app.modules.medications.schemas import (
    MedicationCreateRequest, MedicationResponse,
    MedicationUpdateRequest, AdherenceLogRequest,
    AdherenceLogResponse, AdherenceStats, TodayReminder,
)
from app.modules.auth.schemas import MessageResponse

router = APIRouter()


@router.get("/reminders/today", response_model=list[TodayReminder])
async def get_today_reminders(
    db: AsyncSession = Depends(get_db),
    current_user: TokenPayload = Depends(get_current_user),
):
    """Get all medication reminders for today."""
    return await service.get_todays_reminders(db, current_user.sub)


@router.post("/", response_model=MedicationResponse, status_code=status.HTTP_201_CREATED)
async def create_medication(
    data: MedicationCreateRequest,
    db: AsyncSession = Depends(get_db),
    current_user: TokenPayload = Depends(get_current_user),
):
    """Add a new medication with optional reminder schedules."""
    medication = await service.create_medication(db, current_user.sub, data)
    return MedicationResponse.model_validate(medication)


@router.get("/", response_model=list[MedicationResponse])
async def list_medications(
    active_only: bool = Query(True),
    db: AsyncSession = Depends(get_db),
    current_user: TokenPayload = Depends(get_current_user),
):
    """List user's medications."""
    medications = await service.list_medications(db, current_user.sub, active_only)
    return [MedicationResponse.model_validate(m) for m in medications]


@router.get("/{medication_id}", response_model=MedicationResponse)
async def get_medication(
    medication_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: TokenPayload = Depends(get_current_user),
):
    """Get medication detail."""
    medication = await service.get_medication(db, medication_id, current_user.sub)
    return MedicationResponse.model_validate(medication)


@router.patch("/{medication_id}", response_model=MedicationResponse)
async def update_medication(
    medication_id: str,
    data: MedicationUpdateRequest,
    db: AsyncSession = Depends(get_db),
    current_user: TokenPayload = Depends(get_current_user),
):
    """Update medication information."""
    medication = await service.update_medication(db, medication_id, current_user.sub, data)
    return MedicationResponse.model_validate(medication)


@router.delete("/{medication_id}", response_model=MessageResponse)
async def delete_medication(
    medication_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: TokenPayload = Depends(get_current_user),
):
    """Deactivate a medication."""
    await service.delete_medication(db, medication_id, current_user.sub)
    return MessageResponse(message="Medication deactivated")


@router.post("/adherence", response_model=AdherenceLogResponse)
async def log_adherence(
    data: AdherenceLogRequest,
    db: AsyncSession = Depends(get_db),
    current_user: TokenPayload = Depends(get_current_user),
):
    """Log a medication taken/skipped/snoozed event."""
    log = await service.log_adherence(db, current_user.sub, data)
    return AdherenceLogResponse.model_validate(log)


@router.get("/{medication_id}/adherence", response_model=AdherenceStats)
async def get_adherence_stats(
    medication_id: str,
    period_days: int = Query(30, ge=7, le=365),
    db: AsyncSession = Depends(get_db),
    current_user: TokenPayload = Depends(get_current_user),
):
    """Get adherence statistics for a medication."""
    return await service.get_adherence_stats(db, medication_id, current_user.sub, period_days)
