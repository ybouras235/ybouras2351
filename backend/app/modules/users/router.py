"""Users and doctors API endpoints."""
from typing import Optional
from datetime import datetime
from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.modules.auth.dependencies import get_current_user
from app.modules.auth.schemas import TokenPayload
from app.modules.users import service
from app.modules.users.schemas import (
    DoctorWithUserResponse, DoctorSearchParams,
    PaginatedDoctors, AvailabilitySlotResponse, AvailabilitySlotCreate,
)
from app.core.rbac import UserRole, require_roles

router = APIRouter()


@router.get("/doctors", response_model=PaginatedDoctors)
async def list_doctors(
    specialty: Optional[str] = Query(None),
    city: Optional[str] = Query(None),
    language: Optional[str] = Query(None),
    min_rating: Optional[float] = Query(None, ge=0, le=5),
    max_fee: Optional[float] = Query(None, ge=0),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
    _: TokenPayload = Depends(get_current_user),
):
    """Search and filter available doctors."""
    params = DoctorSearchParams(
        specialty=specialty,
        city=city,
        language=language,
        min_rating=min_rating,
        max_fee=max_fee,
        page=page,
        page_size=page_size,
    )
    return await service.search_doctors(db, params)


@router.get("/doctors/{doctor_id}", response_model=DoctorWithUserResponse)
async def get_doctor(
    doctor_id: str,
    db: AsyncSession = Depends(get_db),
    _: TokenPayload = Depends(get_current_user),
):
    """Get a doctor's full profile by ID."""
    return await service.get_doctor_by_id(db, doctor_id)


@router.get("/doctors/{doctor_id}/availability", response_model=list[AvailabilitySlotResponse])
async def get_doctor_availability(
    doctor_id: str,
    from_date: Optional[datetime] = Query(None),
    db: AsyncSession = Depends(get_db),
    _: TokenPayload = Depends(get_current_user),
):
    """Get available time slots for a specific doctor."""
    slots = await service.get_doctor_availability(db, doctor_id, from_date)
    return [AvailabilitySlotResponse.model_validate(s) for s in slots]


@router.post("/doctors/availability", response_model=list[AvailabilitySlotResponse])
async def create_availability(
    slots: list[AvailabilitySlotCreate],
    db: AsyncSession = Depends(get_db),
    current_user: TokenPayload = Depends(require_roles(UserRole.DOCTOR)),
):
    """Doctor: create availability slots."""
    created = await service.create_availability_slots(db, current_user.sub, slots)
    return [AvailabilitySlotResponse.model_validate(s) for s in created]
