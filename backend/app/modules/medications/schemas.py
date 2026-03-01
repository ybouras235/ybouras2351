"""Pydantic schemas for medications."""
from typing import Optional, List
from datetime import datetime, date, time
from pydantic import BaseModel, field_validator
from app.modules.medications.models import AdherenceStatus


class ReminderScheduleCreate(BaseModel):
    reminder_time: time
    days_of_week: List[int] = [1, 2, 3, 4, 5, 6, 7]

    @field_validator("days_of_week")
    @classmethod
    def check_days(cls, v: List[int]) -> List[int]:
        if not all(1 <= d <= 7 for d in v):
            raise ValueError("Days must be 1-7 (ISO: 1=Mon, 7=Sun)")
        return sorted(set(v))


class MedicationCreateRequest(BaseModel):
    name_fr: str
    name_ar: Optional[str] = None
    name_ary: Optional[str] = None
    dosage: Optional[str] = None
    dosage_unit: Optional[str] = None
    start_date: date
    end_date: Optional[date] = None
    notes: Optional[str] = None
    stock_count: Optional[int] = None
    reminders: List[ReminderScheduleCreate] = []


class MedicationUpdateRequest(BaseModel):
    name_fr: Optional[str] = None
    dosage: Optional[str] = None
    end_date: Optional[date] = None
    is_active: Optional[bool] = None
    notes: Optional[str] = None
    stock_count: Optional[int] = None


class ReminderScheduleResponse(BaseModel):
    id: str
    medication_id: str
    reminder_time: time
    days_of_week: List[int]
    is_active: bool

    model_config = {"from_attributes": True}


class MedicationResponse(BaseModel):
    id: str
    user_id: str
    name_fr: str
    name_ar: Optional[str]
    name_ary: Optional[str]
    dosage: Optional[str]
    dosage_unit: Optional[str]
    start_date: date
    end_date: Optional[date]
    is_active: bool
    notes: Optional[str]
    stock_count: Optional[int]
    stock_alert_at: int
    reminders: List[ReminderScheduleResponse]
    created_at: datetime

    model_config = {"from_attributes": True}


class AdherenceLogRequest(BaseModel):
    medication_id: str
    scheduled_at: datetime
    status: AdherenceStatus
    snooze_count: Optional[int] = 0


class AdherenceLogResponse(BaseModel):
    id: str
    medication_id: str
    scheduled_at: datetime
    taken_at: Optional[datetime]
    status: str
    created_at: datetime

    model_config = {"from_attributes": True}


class AdherenceStats(BaseModel):
    medication_id: str
    medication_name: str
    period_days: int
    total_scheduled: int
    total_taken: int
    total_skipped: int
    adherence_rate: float  # 0.0 - 1.0


class TodayReminder(BaseModel):
    reminder_id: str
    medication_id: str
    medication_name_fr: str
    medication_name_ar: Optional[str]
    medication_name_ary: Optional[str]
    dosage: Optional[str]
    scheduled_time: str  # HH:MM
    status: str
