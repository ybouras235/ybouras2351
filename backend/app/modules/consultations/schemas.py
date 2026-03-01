"""Pydantic schemas for consultations."""
from typing import Optional, List, Any
from datetime import datetime
from pydantic import BaseModel, field_validator
from app.modules.consultations.models import ConsultationStatus, ConsultationType


class PrescriptionItem(BaseModel):
    medication_name_fr: str
    medication_name_ar: Optional[str] = None
    dosage: Optional[str] = None
    frequency: Optional[str] = None
    duration_days: Optional[int] = None
    instructions_fr: Optional[str] = None
    instructions_ar: Optional[str] = None


class ConsultationCreateRequest(BaseModel):
    doctor_id: str
    slot_id: Optional[str] = None
    scheduled_at: datetime
    consultation_type: ConsultationType = ConsultationType.VIDEO
    chief_complaint: Optional[str] = None


class ConsultationStatusUpdate(BaseModel):
    status: ConsultationStatus
    cancel_reason: Optional[str] = None


class ConsultationNotesRequest(BaseModel):
    subjective: Optional[str] = None
    objective: Optional[str] = None
    assessment: Optional[str] = None
    plan: Optional[str] = None
    diagnosis_codes: List[str] = []


class PrescriptionCreateRequest(BaseModel):
    items: List[PrescriptionItem]
    valid_until: Optional[datetime] = None


class ReviewCreateRequest(BaseModel):
    rating: int
    comment: Optional[str] = None

    @field_validator("rating")
    @classmethod
    def check_rating(cls, v: int) -> int:
        if not 1 <= v <= 5:
            raise ValueError("Rating must be between 1 and 5")
        return v


class ConsultationResponse(BaseModel):
    id: str
    patient_id: str
    doctor_id: str
    slot_id: Optional[str]
    status: str
    consultation_type: str
    chief_complaint: Optional[str]
    scheduled_at: datetime
    started_at: Optional[datetime]
    ended_at: Optional[datetime]
    duration_seconds: Optional[int]
    created_at: datetime

    model_config = {"from_attributes": True}


class VideoTokenResponse(BaseModel):
    room_id: str
    token: str
    provider: str = "webrtc"


class PrescriptionResponse(BaseModel):
    id: str
    consultation_id: str
    doctor_id: str
    patient_id: str
    items: Any
    valid_until: Optional[datetime]
    issued_at: datetime

    model_config = {"from_attributes": True}
