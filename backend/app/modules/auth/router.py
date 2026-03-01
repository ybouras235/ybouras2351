"""Authentication API endpoints."""
from fastapi import APIRouter, Depends, Request, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.modules.auth import service
from app.modules.auth.schemas import (
    RegisterRequest, DoctorRegisterRequest, LoginRequest,
    TokenResponse, RefreshRequest, OTPVerifyRequest, ResendOTPRequest,
    ForgotPasswordRequest, ResetPasswordRequest,
    TOTPSetupResponse, TOTPVerifyRequest,
    UserResponse, UpdateProfileRequest, MessageResponse,
)
from app.modules.auth.dependencies import get_current_user, get_current_active_user
from app.modules.auth.schemas import TokenPayload
from app.modules.auth.models import User

router = APIRouter()


@router.post("/register", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
async def register(data: RegisterRequest, db: AsyncSession = Depends(get_db)):
    """Register a new patient account."""
    return await service.register_user(db, data)


@router.post("/register/doctor", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
async def register_doctor(data: DoctorRegisterRequest, db: AsyncSession = Depends(get_db)):
    """Register a new doctor account (requires manual license verification)."""
    return await service.register_user(db, data)


@router.post("/login", response_model=TokenResponse)
async def login(data: LoginRequest, request: Request, db: AsyncSession = Depends(get_db)):
    """Authenticate with phone + password. Returns JWT tokens."""
    ip = request.headers.get("X-Forwarded-For", request.client.host if request.client else "")
    return await service.login_user(db, data, ip=ip)


@router.post("/refresh", response_model=TokenResponse)
async def refresh(data: RefreshRequest):
    """Rotate refresh token and issue new access token."""
    return await service.refresh_tokens(data.refresh_token)


@router.post("/verify-otp", response_model=MessageResponse)
async def verify_otp(data: OTPVerifyRequest, db: AsyncSession = Depends(get_db)):
    """Verify SMS OTP code for phone verification or password reset."""
    success = await service.verify_phone_otp(db, data.phone, data.code, data.purpose)
    if not success:
        from app.exceptions import ValidationError
        raise ValidationError("Invalid or expired OTP code")
    return MessageResponse(message="OTP verified successfully")


@router.post("/resend-otp", response_model=MessageResponse)
async def resend_otp(data: ResendOTPRequest, db: AsyncSession = Depends(get_db)):
    """Resend phone verification OTP (rate limited)."""
    await service.forgot_password(db, data.phone)  # Re-uses the same logic
    return MessageResponse(message="OTP sent if account exists")


@router.post("/forgot-password", response_model=MessageResponse)
async def forgot_password(data: ForgotPasswordRequest, db: AsyncSession = Depends(get_db)):
    """Send password reset OTP to registered phone."""
    await service.forgot_password(db, data.phone)
    return MessageResponse(message="If an account with this phone exists, an OTP has been sent")


@router.post("/reset-password", response_model=MessageResponse)
async def reset_password(data: ResetPasswordRequest, db: AsyncSession = Depends(get_db)):
    """Reset password using OTP code."""
    await service.reset_password(db, data.phone, data.otp_code, data.new_password)
    return MessageResponse(message="Password reset successfully")


@router.post("/2fa/setup", response_model=TOTPSetupResponse)
async def setup_2fa(current_user: TokenPayload = Depends(get_current_user)):
    """Generate TOTP secret and provisioning URI for authenticator app setup."""
    from app.database import AsyncSessionLocal
    async with AsyncSessionLocal() as db:
        result = await service.setup_totp(db, current_user.sub)
    return TOTPSetupResponse(**result)


@router.post("/2fa/enable", response_model=MessageResponse)
async def enable_2fa(
    data: TOTPVerifyRequest,
    current_user: TokenPayload = Depends(get_current_user),
):
    """Confirm TOTP code to enable 2FA on the account."""
    from app.database import AsyncSessionLocal
    async with AsyncSessionLocal() as db:
        await service.enable_totp(db, current_user.sub, data.code)
    return MessageResponse(message="2FA enabled successfully")


@router.post("/2fa/disable", response_model=MessageResponse)
async def disable_2fa(
    data: TOTPVerifyRequest,
    current_user: TokenPayload = Depends(get_current_user),
):
    """Disable 2FA by verifying current TOTP code."""
    from app.database import AsyncSessionLocal
    async with AsyncSessionLocal() as db:
        await service.disable_totp(db, current_user.sub, data.code)
    return MessageResponse(message="2FA disabled")


@router.get("/me", response_model=UserResponse)
async def get_me(user: User = Depends(get_current_active_user)):
    """Get current authenticated user profile."""
    return UserResponse.model_validate(user)


@router.patch("/me", response_model=UserResponse)
async def update_me(
    data: UpdateProfileRequest,
    user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db),
):
    """Update current user profile."""
    for field, value in data.model_dump(exclude_none=True).items():
        setattr(user, field, value)
    await db.commit()
    await db.refresh(user)
    return UserResponse.model_validate(user)


@router.post("/logout", response_model=MessageResponse)
async def logout(current_user: TokenPayload = Depends(get_current_user)):
    """Invalidate the current access token."""
    await service.logout_user(current_user.jti, current_user.exp)
    return MessageResponse(message="Logged out successfully")
