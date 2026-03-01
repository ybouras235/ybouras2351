"""Pydantic schemas for users and doctor profiles."""
from typing import Optional, List
from datetime import datetime
from pydantic import BaseModel


class DoctorProfileResponse(BaseModel):
    id: str
    user_id: str
    specialty: str
    license_number: str
    license_verified: bool
    bio_fr: Optional[str]
    bio_ar: Optional[str]
    bio_ary: Optional[str]
    consultation_fee: Optional[float]
    city: Optional[str]
    languages: List[str]
    rating: float
    total_reviews: int
    years_experience: Optional[int]

    model_config = {"from_attributes": True}


class DoctorWithUserResponse(BaseModel):
    id: str
    first_name: str
    last_name: str
    phone: str
    avatar_url: Optional[str]
    language_pref: str
    doctor_profile: DoctorProfileResponse

    model_config = {"from_attributes": True}


class AvailabilitySlotResponse(BaseModel):
    id: str
    doctor_id: str
    start_time: datetime
    end_time: datetime
    is_booked: bool

    model_config = {"from_attributes": True}


class AvailabilitySlotCreate(BaseModel):
    start_time: datetime
    end_time: datetime
    recurrence_rule: Optional[str] = None


class DoctorSearchParams(BaseModel):
    specialty: Optional[str] = None
    city: Optional[str] = None
    language: Optional[str] = None
    min_rating: Optional[float] = None
    max_fee: Optional[float] = None
    available_from: Optional[datetime] = None
    page: int = 1
    page_size: int = 20


class PaginatedDoctors(BaseModel):
    items: List[DoctorWithUserResponse]
    total: int
    page: int
    page_size: int
    pages: int
