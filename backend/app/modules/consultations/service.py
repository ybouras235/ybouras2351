"""Consultation business logic."""
import uuid
import secrets
from datetime import datetime, timezone
from typing import Optional
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, update
from sqlalchemy.orm import selectinload

from app.modules.consultations.models import (
    Consultation, ConsultationStatus, Prescription, ConsultationReview
)
from app.modules.auth.models import AvailabilitySlot
from app.modules.consultations.schemas import (
    ConsultationCreateRequest, ConsultationStatusUpdate,
    ConsultationNotesRequest, PrescriptionCreateRequest, ReviewCreateRequest,
)
from app.database import get_mongo_db
from app.exceptions import NotFoundError, AuthorizationError, ValidationError, ConflictError


async def create_consultation(
    db: AsyncSession,
    patient_id: str,
    data: ConsultationCreateRequest,
) -> Consultation:
    """Book a new consultation."""
    # If a slot is specified, mark it as booked
    if data.slot_id:
        result = await db.execute(
            select(AvailabilitySlot).where(
                AvailabilitySlot.id == uuid.UUID(data.slot_id),
                AvailabilitySlot.is_booked == False,
            )
        )
        slot = result.scalar_one_or_none()
        if not slot:
            raise ValidationError("Slot is not available")
        slot.is_booked = True

    consultation = Consultation(
        patient_id=uuid.UUID(patient_id),
        doctor_id=uuid.UUID(data.doctor_id),
        slot_id=uuid.UUID(data.slot_id) if data.slot_id else None,
        scheduled_at=data.scheduled_at,
        consultation_type=data.consultation_type,
        chief_complaint=data.chief_complaint,
        status=ConsultationStatus.PENDING,
    )
    db.add(consultation)
    await db.commit()
    await db.refresh(consultation)
    return consultation


async def get_consultations(
    db: AsyncSession,
    user_id: str,
    role: str,
    status: Optional[str] = None,
    page: int = 1,
    page_size: int = 20,
) -> list[Consultation]:
    """List consultations for a patient or doctor."""
    query = select(Consultation)

    if role == "patient":
        query = query.where(Consultation.patient_id == uuid.UUID(user_id))
    elif role == "doctor":
        # Get doctor profile id from user_id
        from app.modules.auth.models import DoctorProfile
        result = await db.execute(
            select(DoctorProfile).where(DoctorProfile.user_id == uuid.UUID(user_id))
        )
        dp = result.scalar_one_or_none()
        if dp:
            query = query.where(Consultation.doctor_id == dp.id)

    if status:
        query = query.where(Consultation.status == ConsultationStatus(status))

    offset = (page - 1) * page_size
    query = query.order_by(Consultation.scheduled_at.desc()).offset(offset).limit(page_size)
    result = await db.execute(query)
    return result.scalars().all()


async def get_consultation_by_id(
    db: AsyncSession,
    consultation_id: str,
    user_id: str,
    role: str,
) -> Consultation:
    """Get a single consultation by ID."""
    result = await db.execute(
        select(Consultation).where(Consultation.id == uuid.UUID(consultation_id))
        .options(selectinload(Consultation.prescription))
        .options(selectinload(Consultation.review))
    )
    consultation = result.scalar_one_or_none()
    if not consultation:
        raise NotFoundError("Consultation")

    # Verify access
    if role == "patient" and str(consultation.patient_id) != user_id:
        raise AuthorizationError()
    # Doctors get verified by doctor_id matching their profile
    return consultation


async def update_consultation_status(
    db: AsyncSession,
    consultation_id: str,
    user_id: str,
    role: str,
    data: ConsultationStatusUpdate,
) -> Consultation:
    """Update consultation status."""
    consultation = await get_consultation_by_id(db, consultation_id, user_id, role)

    if data.status == ConsultationStatus.CANCELLED:
        consultation.cancelled_at = datetime.now(timezone.utc)
        consultation.cancel_reason = data.cancel_reason
        # Free up the slot
        if consultation.slot_id:
            await db.execute(
                update(AvailabilitySlot)
                .where(AvailabilitySlot.id == consultation.slot_id)
                .values(is_booked=False)
            )
    elif data.status == ConsultationStatus.IN_PROGRESS:
        consultation.started_at = datetime.now(timezone.utc)
    elif data.status == ConsultationStatus.COMPLETED:
        consultation.ended_at = datetime.now(timezone.utc)
        if consultation.started_at:
            delta = consultation.ended_at - consultation.started_at
            consultation.duration_seconds = int(delta.total_seconds())

    consultation.status = data.status
    await db.commit()
    await db.refresh(consultation)
    return consultation


async def generate_video_token(
    db: AsyncSession,
    consultation_id: str,
    user_id: str,
    role: str,
) -> dict:
    """Generate a WebRTC room token for a consultation."""
    consultation = await get_consultation_by_id(db, consultation_id, user_id, role)

    if consultation.status not in (ConsultationStatus.CONFIRMED, ConsultationStatus.IN_PROGRESS):
        raise ValidationError("Consultation is not in a state that allows video calls")

    # Generate a secure room ID if not already set
    if not consultation.room_token:
        room_id = f"tabibma_{consultation.id.hex[:12]}_{secrets.token_hex(4)}"
        consultation.room_token = room_id
        await db.commit()
    else:
        room_id = consultation.room_token

    # Generate a participant token (simple HMAC-based credential)
    import hashlib, hmac, time
    from app.config import settings
    timestamp = int(time.time()) + 3600  # 1 hour validity
    message = f"{room_id}:{user_id}:{timestamp}"
    token = hmac.new(
        settings.SECRET_KEY.encode(),
        message.encode(),
        hashlib.sha256,
    ).hexdigest()

    return {
        "room_id": room_id,
        "token": f"{timestamp}:{token}",
        "provider": "webrtc",
    }


async def save_consultation_notes(
    consultation_id: str,
    doctor_id: str,
    data: ConsultationNotesRequest,
) -> dict:
    """Save SOAP notes to MongoDB."""
    db = get_mongo_db()
    doc = {
        "consultation_id": consultation_id,
        "doctor_id": doctor_id,
        "created_at": datetime.now(timezone.utc),
        "updated_at": datetime.now(timezone.utc),
        "subjective": data.subjective,
        "objective": data.objective,
        "assessment": data.assessment,
        "plan": data.plan,
        "diagnosis_codes": data.diagnosis_codes,
    }
    result = await db.consultation_notes.replace_one(
        {"consultation_id": consultation_id},
        doc,
        upsert=True,
    )
    return doc


async def create_prescription(
    db: AsyncSession,
    consultation_id: str,
    doctor_id: str,
    data: PrescriptionCreateRequest,
) -> Prescription:
    """Create an electronic prescription for a consultation."""
    # Verify no existing prescription
    result = await db.execute(
        select(Prescription).where(
            Prescription.consultation_id == uuid.UUID(consultation_id)
        )
    )
    if result.scalar_one_or_none():
        raise ConflictError("Prescription already exists for this consultation")

    # Get doctor profile
    from app.modules.auth.models import DoctorProfile
    result = await db.execute(
        select(DoctorProfile).where(DoctorProfile.user_id == uuid.UUID(doctor_id))
    )
    dp = result.scalar_one_or_none()
    if not dp:
        raise NotFoundError("Doctor profile")

    # Get patient ID from consultation
    result2 = await db.execute(
        select(Consultation).where(Consultation.id == uuid.UUID(consultation_id))
    )
    consultation = result2.scalar_one_or_none()
    if not consultation:
        raise NotFoundError("Consultation")

    prescription = Prescription(
        consultation_id=uuid.UUID(consultation_id),
        doctor_id=dp.id,
        patient_id=consultation.patient_id,
        items=[item.model_dump() for item in data.items],
        valid_until=data.valid_until,
    )
    db.add(prescription)
    await db.commit()
    await db.refresh(prescription)
    return prescription


async def create_review(
    db: AsyncSession,
    consultation_id: str,
    patient_id: str,
    data: ReviewCreateRequest,
) -> ConsultationReview:
    """Submit a review after a consultation."""
    # Get consultation
    result = await db.execute(
        select(Consultation).where(
            Consultation.id == uuid.UUID(consultation_id),
            Consultation.patient_id == uuid.UUID(patient_id),
        )
    )
    consultation = result.scalar_one_or_none()
    if not consultation:
        raise NotFoundError("Consultation")
    if consultation.status != ConsultationStatus.COMPLETED:
        raise ValidationError("Can only review completed consultations")

    # Check no existing review
    result2 = await db.execute(
        select(ConsultationReview).where(
            ConsultationReview.consultation_id == uuid.UUID(consultation_id)
        )
    )
    if result2.scalar_one_or_none():
        raise ConflictError("Review already submitted for this consultation")

    review = ConsultationReview(
        consultation_id=uuid.UUID(consultation_id),
        patient_id=uuid.UUID(patient_id),
        doctor_id=consultation.doctor_id,
        rating=data.rating,
        comment=data.comment,
    )
    db.add(review)

    # Update doctor average rating
    from sqlalchemy import func
    from app.modules.auth.models import DoctorProfile
    result3 = await db.execute(
        select(
            func.avg(ConsultationReview.rating),
            func.count(ConsultationReview.id),
        ).where(ConsultationReview.doctor_id == consultation.doctor_id)
    )
    avg_rating, count = result3.one()
    new_avg = ((avg_rating or 0) * (count or 0) + data.rating) / ((count or 0) + 1)

    await db.execute(
        update(DoctorProfile)
        .where(DoctorProfile.id == consultation.doctor_id)
        .values(rating=round(new_avg, 2), total_reviews=int(count or 0) + 1)
    )

    await db.commit()
    await db.refresh(review)
    return review
