"""User and doctor search business logic."""
import math
from typing import Optional
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from sqlalchemy.orm import selectinload

from app.modules.auth.models import User, DoctorProfile, AvailabilitySlot, UserRole
from app.modules.users.schemas import DoctorSearchParams, PaginatedDoctors, DoctorWithUserResponse
from app.exceptions import NotFoundError


async def search_doctors(
    db: AsyncSession,
    params: DoctorSearchParams,
) -> PaginatedDoctors:
    """Search doctors with filtering and pagination."""
    query = (
        select(User)
        .join(DoctorProfile, User.id == DoctorProfile.user_id)
        .where(User.role == UserRole.DOCTOR, User.is_active == True)
        .options(selectinload(User.doctor_profile))
    )

    if params.specialty:
        query = query.where(
            DoctorProfile.specialty.ilike(f"%{params.specialty}%")
        )
    if params.city:
        query = query.where(
            DoctorProfile.city.ilike(f"%{params.city}%")
        )
    if params.language:
        query = query.where(
            DoctorProfile.languages.contains([params.language])
        )
    if params.min_rating is not None:
        query = query.where(DoctorProfile.rating >= params.min_rating)
    if params.max_fee is not None:
        query = query.where(DoctorProfile.consultation_fee <= params.max_fee)

    # Count total
    count_query = select(func.count()).select_from(query.subquery())
    total_result = await db.execute(count_query)
    total = total_result.scalar() or 0

    # Apply pagination
    offset = (params.page - 1) * params.page_size
    query = query.offset(offset).limit(params.page_size)
    query = query.order_by(DoctorProfile.rating.desc())

    result = await db.execute(query)
    users = result.scalars().all()

    pages = math.ceil(total / params.page_size) if total > 0 else 1

    return PaginatedDoctors(
        items=[DoctorWithUserResponse.model_validate(u) for u in users],
        total=total,
        page=params.page,
        page_size=params.page_size,
        pages=pages,
    )


async def get_doctor_by_id(db: AsyncSession, doctor_id: str) -> DoctorWithUserResponse:
    """Get a single doctor's full profile."""
    import uuid
    result = await db.execute(
        select(User)
        .join(DoctorProfile, User.id == DoctorProfile.user_id)
        .where(DoctorProfile.id == uuid.UUID(doctor_id))
        .options(selectinload(User.doctor_profile))
    )
    user = result.scalar_one_or_none()
    if not user:
        raise NotFoundError("Doctor")
    return DoctorWithUserResponse.model_validate(user)


async def get_doctor_availability(
    db: AsyncSession,
    doctor_id: str,
    available_from=None,
) -> list:
    """Get available (non-booked) slots for a doctor."""
    import uuid
    from datetime import datetime, timezone

    now = available_from or datetime.now(timezone.utc)
    result = await db.execute(
        select(AvailabilitySlot)
        .where(
            AvailabilitySlot.doctor_id == uuid.UUID(doctor_id),
            AvailabilitySlot.is_booked == False,
            AvailabilitySlot.start_time >= now,
        )
        .order_by(AvailabilitySlot.start_time)
        .limit(50)
    )
    return result.scalars().all()


async def create_availability_slots(
    db: AsyncSession,
    doctor_id: str,
    slots_data: list,
) -> list:
    """Create availability slots for a doctor."""
    import uuid
    slots = []
    for s in slots_data:
        slot = AvailabilitySlot(
            doctor_id=uuid.UUID(doctor_id),
            start_time=s.start_time,
            end_time=s.end_time,
            recurrence_rule=s.recurrence_rule,
        )
        db.add(slot)
        slots.append(slot)
    await db.commit()
    for s in slots:
        await db.refresh(s)
    return slots
