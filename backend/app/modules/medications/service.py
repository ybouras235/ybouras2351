"""Medication management business logic."""
import uuid
from datetime import datetime, timezone, date, timedelta
from typing import Optional
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from sqlalchemy.orm import selectinload

from app.modules.medications.models import (
    Medication, ReminderSchedule, MedicationLog, AdherenceStatus
)
from app.modules.medications.schemas import (
    MedicationCreateRequest, MedicationUpdateRequest,
    AdherenceLogRequest, AdherenceStats, TodayReminder,
)
from app.exceptions import NotFoundError, AuthorizationError


async def create_medication(
    db: AsyncSession,
    user_id: str,
    data: MedicationCreateRequest,
) -> Medication:
    """Create a new medication with optional reminder schedules."""
    medication = Medication(
        user_id=uuid.UUID(user_id),
        name_fr=data.name_fr,
        name_ar=data.name_ar,
        name_ary=data.name_ary,
        dosage=data.dosage,
        dosage_unit=data.dosage_unit,
        start_date=data.start_date,
        end_date=data.end_date,
        notes=data.notes,
        stock_count=data.stock_count,
    )
    db.add(medication)
    await db.flush()  # Get medication.id

    # Create reminder schedules
    for reminder_data in data.reminders:
        reminder = ReminderSchedule(
            medication_id=medication.id,
            user_id=uuid.UUID(user_id),
            reminder_time=reminder_data.reminder_time,
            days_of_week=reminder_data.days_of_week,
        )
        db.add(reminder)

    await db.commit()
    await db.refresh(medication)

    # Reload with reminders
    result = await db.execute(
        select(Medication)
        .where(Medication.id == medication.id)
        .options(selectinload(Medication.reminders))
    )
    return result.scalar_one()


async def list_medications(
    db: AsyncSession,
    user_id: str,
    active_only: bool = True,
) -> list[Medication]:
    """List medications for a user."""
    query = (
        select(Medication)
        .where(Medication.user_id == uuid.UUID(user_id))
        .options(selectinload(Medication.reminders))
        .order_by(Medication.created_at.desc())
    )
    if active_only:
        query = query.where(Medication.is_active == True)

    result = await db.execute(query)
    return result.scalars().all()


async def get_medication(
    db: AsyncSession,
    medication_id: str,
    user_id: str,
) -> Medication:
    """Get a medication by ID, verifying ownership."""
    result = await db.execute(
        select(Medication)
        .where(Medication.id == uuid.UUID(medication_id))
        .options(selectinload(Medication.reminders))
    )
    medication = result.scalar_one_or_none()
    if not medication:
        raise NotFoundError("Medication")
    if str(medication.user_id) != user_id:
        raise AuthorizationError()
    return medication


async def update_medication(
    db: AsyncSession,
    medication_id: str,
    user_id: str,
    data: MedicationUpdateRequest,
) -> Medication:
    """Update medication details."""
    medication = await get_medication(db, medication_id, user_id)
    for field, value in data.model_dump(exclude_none=True).items():
        setattr(medication, field, value)
    await db.commit()
    await db.refresh(medication)
    return medication


async def delete_medication(
    db: AsyncSession,
    medication_id: str,
    user_id: str,
) -> None:
    """Soft-delete a medication (set inactive)."""
    medication = await get_medication(db, medication_id, user_id)
    medication.is_active = False
    await db.commit()


async def log_adherence(
    db: AsyncSession,
    user_id: str,
    data: AdherenceLogRequest,
) -> MedicationLog:
    """Log a medication taken/skipped/snoozed event."""
    log = MedicationLog(
        medication_id=uuid.UUID(data.medication_id),
        user_id=uuid.UUID(user_id),
        scheduled_at=data.scheduled_at,
        taken_at=datetime.now(timezone.utc) if data.status == AdherenceStatus.TAKEN else None,
        status=data.status,
        snooze_count=data.snooze_count or 0,
    )
    db.add(log)

    # Decrease stock count if taken
    if data.status == AdherenceStatus.TAKEN:
        result = await db.execute(
            select(Medication).where(Medication.id == uuid.UUID(data.medication_id))
        )
        med = result.scalar_one_or_none()
        if med and med.stock_count is not None and med.stock_count > 0:
            med.stock_count -= 1

    await db.commit()
    await db.refresh(log)
    return log


async def get_adherence_stats(
    db: AsyncSession,
    medication_id: str,
    user_id: str,
    period_days: int = 30,
) -> AdherenceStats:
    """Calculate medication adherence statistics."""
    medication = await get_medication(db, medication_id, user_id)
    since = datetime.now(timezone.utc) - timedelta(days=period_days)

    result = await db.execute(
        select(
            func.count(MedicationLog.id).label("total"),
            func.sum(
                func.cast(MedicationLog.status == AdherenceStatus.TAKEN, Integer := None)
            ).label("taken"),
            func.sum(
                func.cast(MedicationLog.status == AdherenceStatus.SKIPPED, Integer := None)
            ).label("skipped"),
        ).where(
            MedicationLog.medication_id == uuid.UUID(medication_id),
            MedicationLog.scheduled_at >= since,
        )
    )
    row = result.one()
    total = int(row.total or 0)
    taken = int(row.taken or 0)
    skipped = int(row.skipped or 0)
    rate = taken / total if total > 0 else 0.0

    return AdherenceStats(
        medication_id=medication_id,
        medication_name=medication.name_fr,
        period_days=period_days,
        total_scheduled=total,
        total_taken=taken,
        total_skipped=skipped,
        adherence_rate=round(rate, 4),
    )


async def get_todays_reminders(
    db: AsyncSession,
    user_id: str,
) -> list[TodayReminder]:
    """Get all medication reminders scheduled for today."""
    from datetime import date as date_type
    today = date_type.today()
    # ISO weekday: 1=Mon, 7=Sun
    today_dow = today.isoweekday()

    result = await db.execute(
        select(ReminderSchedule)
        .join(Medication, ReminderSchedule.medication_id == Medication.id)
        .where(
            ReminderSchedule.user_id == uuid.UUID(user_id),
            ReminderSchedule.is_active == True,
            Medication.is_active == True,
            Medication.start_date <= today,
        )
        .options(selectinload(ReminderSchedule.medication))
        .order_by(ReminderSchedule.reminder_time)
    )
    reminders = result.scalars().all()

    # Filter by day of week
    today_reminders = [r for r in reminders if today_dow in r.days_of_week]

    result_list = []
    for r in today_reminders:
        med = r.medication
        # Check if already logged today
        scheduled_dt = datetime.combine(today, r.reminder_time).astimezone(timezone.utc)
        log_result = await db.execute(
            select(MedicationLog).where(
                MedicationLog.medication_id == r.medication_id,
                MedicationLog.scheduled_at == scheduled_dt,
            ).limit(1)
        )
        log = log_result.scalar_one_or_none()

        result_list.append(TodayReminder(
            reminder_id=str(r.id),
            medication_id=str(med.id),
            medication_name_fr=med.name_fr,
            medication_name_ar=med.name_ar,
            medication_name_ary=med.name_ary,
            dosage=med.dosage,
            scheduled_time=r.reminder_time.strftime("%H:%M"),
            status=log.status.value if log else AdherenceStatus.PENDING.value,
        ))

    return result_list
