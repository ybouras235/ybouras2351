"""Pydantic schemas for authentication endpoints."""
import re
from typing import Optional
from datetime import datetime
from pydantic import BaseModel, EmailStr, field_validator, model_validator
from app.modules.auth.models import UserRole, LanguagePreference, Gender


# ─── Phone validation ──────────────────────────────────────────────────────────

MOROCCO_PHONE_RE = re.compile(r"^\+212[5-7]\d{8}$")


def validate_phone(v: str) -> str:
    v = v.strip().replace(" ", "").replace("-", "")
    if not MOROCCO_PHONE_RE.match(v):
        raise ValueError("Phone must be a valid Moroccan number: +212XXXXXXXXX")
    return v


# ─── Registration ─────────────────────────────────────────────────────────────

class RegisterRequest(BaseModel):
    phone: str
    password: str
    first_name: str
    last_name: str
    role: UserRole = UserRole.PATIENT
    email: Optional[EmailStr] = None
    language_pref: LanguagePreference = LanguagePreference.FR

    @field_validator("phone")
    @classmethod
    def check_phone(cls, v: str) -> str:
        return validate_phone(v)

    @field_validator("password")
    @classmethod
    def check_password(cls, v: str) -> str:
        if len(v) < 8:
            raise ValueError("Password must be at least 8 characters")
        if not any(c.isupper() for c in v):
            raise ValueError("Password must contain at least one uppercase letter")
        if not any(c.isdigit() for c in v):
            raise ValueError("Password must contain at least one digit")
        return v

    @field_validator("first_name", "last_name")
    @classmethod
    def check_name(cls, v: str) -> str:
        v = v.strip()
        if len(v) < 2:
            raise ValueError("Name must be at least 2 characters")
        return v


class DoctorRegisterRequest(RegisterRequest):
    """Extended registration for doctors."""
    role: UserRole = UserRole.DOCTOR
    specialty: str
    license_number: str
    city: Optional[str] = None
    languages: list[str] = ["fr"]
    consultation_fee: Optional[float] = None


# ─── Login ─────────────────────────────────────────────────────────────────────

class LoginRequest(BaseModel):
    phone: str
    password: str
    totp_code: Optional[str] = None  # Required if 2FA is enabled

    @field_validator("phone")
    @classmethod
    def check_phone(cls, v: str) -> str:
        return validate_phone(v)


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    requires_2fa: bool = False
    user_id: str
    role: str


class RefreshRequest(BaseModel):
    refresh_token: str


# ─── OTP ──────────────────────────────────────────────────────────────────────

class OTPVerifyRequest(BaseModel):
    phone: str
    code: str
    purpose: str = "verify_phone"

    @field_validator("phone")
    @classmethod
    def check_phone(cls, v: str) -> str:
        return validate_phone(v)

    @field_validator("code")
    @classmethod
    def check_code(cls, v: str) -> str:
        v = v.strip()
        if not v.isdigit() or len(v) != 6:
            raise ValueError("OTP must be a 6-digit number")
        return v


class ResendOTPRequest(BaseModel):
    phone: str

    @field_validator("phone")
    @classmethod
    def check_phone(cls, v: str) -> str:
        return validate_phone(v)


# ─── Password reset ────────────────────────────────────────────────────────────

class ForgotPasswordRequest(BaseModel):
    phone: str

    @field_validator("phone")
    @classmethod
    def check_phone(cls, v: str) -> str:
        return validate_phone(v)


class ResetPasswordRequest(BaseModel):
    phone: str
    otp_code: str
    new_password: str

    @field_validator("phone")
    @classmethod
    def check_phone(cls, v: str) -> str:
        return validate_phone(v)

    @field_validator("new_password")
    @classmethod
    def check_password(cls, v: str) -> str:
        if len(v) < 8:
            raise ValueError("Password must be at least 8 characters")
        if not any(c.isupper() for c in v):
            raise ValueError("Password must contain at least one uppercase letter")
        if not any(c.isdigit() for c in v):
            raise ValueError("Password must contain at least one digit")
        return v


# ─── 2FA TOTP ─────────────────────────────────────────────────────────────────

class TOTPSetupResponse(BaseModel):
    provisioning_uri: str
    secret: str  # Only returned on setup, show once


class TOTPVerifyRequest(BaseModel):
    code: str

    @field_validator("code")
    @classmethod
    def check_code(cls, v: str) -> str:
        v = v.strip()
        if not v.isdigit() or len(v) != 6:
            raise ValueError("TOTP must be a 6-digit number")
        return v


# ─── User profile ─────────────────────────────────────────────────────────────

class UserResponse(BaseModel):
    id: str
    phone: str
    email: Optional[str]
    first_name: str
    last_name: str
    role: str
    language_pref: str
    is_verified: bool
    is_active: bool
    totp_enabled: bool
    avatar_url: Optional[str]
    created_at: datetime

    model_config = {"from_attributes": True}


class UpdateProfileRequest(BaseModel):
    first_name: Optional[str] = None
    last_name: Optional[str] = None
    email: Optional[EmailStr] = None
    language_pref: Optional[LanguagePreference] = None
    fcm_token: Optional[str] = None


# ─── Token payload (decoded JWT) ──────────────────────────────────────────────

class TokenPayload(BaseModel):
    sub: str  # user_id
    role: str
    jti: str
    two_fa_verified: bool = False
    exp: int
    iat: int


# ─── Generic responses ────────────────────────────────────────────────────────

class MessageResponse(BaseModel):
    message: str
