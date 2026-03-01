"""Authentication business logic."""
import uuid
from datetime import datetime, timedelta, timezone
from typing import Optional

from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, update

from app.modules.auth.models import User, DoctorProfile, OTPCode, OTPPurpose, UserRole
from app.modules.auth.schemas import (
    RegisterRequest, DoctorRegisterRequest, LoginRequest,
    TokenResponse, UserResponse,
)
from app.modules.auth.security import (
    hash_password, verify_password, generate_otp, hash_otp, verify_otp_hash,
    create_access_token, create_refresh_token,
    blacklist_token, store_refresh_token_family, invalidate_refresh_token_family,
    get_family_current_jti, decode_token,
    generate_totp_secret, encrypt_totp_secret, verify_totp,
    generate_totp_provisioning_uri,
)
from app.core.audit import log_audit_event
from app.exceptions import (
    AuthenticationError, ConflictError, NotFoundError, ValidationError
)
from app.config import settings


async def _send_sms_otp(phone: str, code: str) -> None:
    """Send OTP via Twilio SMS. Falls back to console log in dev."""
    if settings.TWILIO_ACCOUNT_SID and settings.TWILIO_AUTH_TOKEN:
        from twilio.rest import Client
        client = Client(settings.TWILIO_ACCOUNT_SID, settings.TWILIO_AUTH_TOKEN)
        client.messages.create(
            body=f"Votre code TabibMa: {code}. Valable 5 minutes.",
            from_=settings.TWILIO_FROM_NUMBER,
            to=phone,
        )
    else:
        # Dev mode: log to console
        print(f"[DEV] OTP for {phone}: {code}")


async def _create_and_send_otp(
    db: AsyncSession,
    phone: str,
    purpose: OTPPurpose,
    user_id: Optional[uuid.UUID] = None,
) -> None:
    """Generate, store, and send an OTP."""
    code = generate_otp()
    expires_at = datetime.now(timezone.utc) + timedelta(minutes=5)
    otp = OTPCode(
        user_id=user_id,
        phone=phone,
        code_hash=hash_otp(code),
        purpose=purpose,
        expires_at=expires_at,
    )
    db.add(otp)
    await db.flush()
    await _send_sms_otp(phone, code)


async def register_user(db: AsyncSession, data: RegisterRequest) -> UserResponse:
    """Register a new patient or doctor."""
    # Check phone uniqueness
    result = await db.execute(select(User).where(User.phone == data.phone))
    if result.scalar_one_or_none():
        raise ConflictError("A user with this phone number already exists")

    # Check email uniqueness if provided
    if data.email:
        result = await db.execute(select(User).where(User.email == data.email))
        if result.scalar_one_or_none():
            raise ConflictError("A user with this email already exists")

    user = User(
        phone=data.phone,
        email=data.email,
        password_hash=hash_password(data.password),
        role=data.role,
        first_name=data.first_name,
        last_name=data.last_name,
        language_pref=data.language_pref,
    )
    db.add(user)
    await db.flush()  # Get user.id before creating OTP

    # Create doctor profile if registering as doctor
    if data.role == UserRole.DOCTOR and isinstance(data, DoctorRegisterRequest):
        doctor = DoctorProfile(
            user_id=user.id,
            specialty=data.specialty,
            license_number=data.license_number,
            city=data.city,
            languages=data.languages,
            consultation_fee=data.consultation_fee,
        )
        db.add(doctor)

    # Send phone verification OTP
    await _create_and_send_otp(db, data.phone, OTPPurpose.VERIFY_PHONE, user.id)
    await db.commit()
    await db.refresh(user)

    await log_audit_event(
        action="user_registered",
        user_id=str(user.id),
        resource_type="user",
        resource_id=str(user.id),
        metadata={"role": data.role.value},
    )

    return UserResponse.model_validate(user)


async def login_user(db: AsyncSession, data: LoginRequest, ip: str = "") -> TokenResponse:
    """Authenticate a user and issue JWT tokens."""
    result = await db.execute(select(User).where(User.phone == data.phone))
    user = result.scalar_one_or_none()

    if not user or not verify_password(data.password, user.password_hash):
        await log_audit_event(
            action="login_failed",
            resource_type="user",
            ip_address=ip,
            metadata={"phone": data.phone},
        )
        raise AuthenticationError("Invalid phone number or password")

    if not user.is_active:
        raise AuthenticationError("Account is deactivated")

    # If 2FA is enabled, validate TOTP
    two_fa_verified = False
    if user.totp_enabled:
        if not data.totp_code:
            # Return partial response indicating 2FA required
            return TokenResponse(
                access_token="",
                refresh_token="",
                requires_2fa=True,
                user_id=str(user.id),
                role=user.role.value,
            )
        if not verify_totp(user.totp_secret, data.totp_code):
            raise AuthenticationError("Invalid 2FA code")
        two_fa_verified = True

    # Issue tokens
    access_token = create_access_token(
        user_id=str(user.id),
        role=user.role.value,
        two_fa_verified=two_fa_verified,
    )
    refresh_token, refresh_jti, family_id = create_refresh_token(str(user.id))
    await store_refresh_token_family(family_id, refresh_jti)

    await log_audit_event(
        action="login_success",
        user_id=str(user.id),
        resource_type="user",
        resource_id=str(user.id),
        ip_address=ip,
    )

    return TokenResponse(
        access_token=access_token,
        refresh_token=refresh_token,
        requires_2fa=False,
        user_id=str(user.id),
        role=user.role.value,
    )


async def refresh_tokens(refresh_token: str) -> TokenResponse:
    """Rotate refresh token and issue new access token."""
    from jose import JWTError
    try:
        payload = decode_token(refresh_token)
    except JWTError:
        raise AuthenticationError("Invalid refresh token")

    if payload.get("type") != "refresh":
        raise AuthenticationError("Invalid token type")

    user_id = payload.get("sub")
    family_id = payload.get("family")
    jti = payload.get("jti")

    # Check that this JTI is the current valid one for its family
    current_jti = await get_family_current_jti(family_id)
    if current_jti != jti:
        # Token reuse detected — invalidate entire family
        await invalidate_refresh_token_family(family_id)
        raise AuthenticationError("Token reuse detected. Please log in again.")

    # Get user role
    from app.database import AsyncSessionLocal
    async with AsyncSessionLocal() as db:
        result = await db.execute(
            select(User).where(User.id == uuid.UUID(user_id))
        )
        user = result.scalar_one_or_none()
        if not user or not user.is_active:
            raise AuthenticationError("User not found or deactivated")
        role = user.role.value

    # Issue new tokens (rotate)
    new_access = create_access_token(user_id=user_id, role=role)
    new_refresh, new_jti, _ = create_refresh_token(user_id, family_id=family_id)
    await store_refresh_token_family(family_id, new_jti)

    return TokenResponse(
        access_token=new_access,
        refresh_token=new_refresh,
        user_id=user_id,
        role=role,
    )


async def verify_phone_otp(db: AsyncSession, phone: str, code: str, purpose: str) -> bool:
    """Verify an SMS OTP code and mark it as used."""
    now = datetime.now(timezone.utc)
    result = await db.execute(
        select(OTPCode).where(
            OTPCode.phone == phone,
            OTPCode.purpose == OTPPurpose(purpose),
            OTPCode.is_used == False,
            OTPCode.expires_at > now,
        ).order_by(OTPCode.created_at.desc()).limit(1)
    )
    otp = result.scalar_one_or_none()
    if not otp or not verify_otp_hash(code, otp.code_hash):
        return False

    # Mark used
    otp.is_used = True

    # Activate user if this was phone verification
    if purpose == OTPPurpose.VERIFY_PHONE.value:
        result = await db.execute(select(User).where(User.phone == phone))
        user = result.scalar_one_or_none()
        if user:
            user.is_verified = True

    await db.commit()
    return True


async def forgot_password(db: AsyncSession, phone: str) -> None:
    """Send a password reset OTP."""
    result = await db.execute(select(User).where(User.phone == phone))
    user = result.scalar_one_or_none()
    if not user:
        # Don't reveal if user exists
        return
    await _create_and_send_otp(db, phone, OTPPurpose.RESET_PASSWORD, user.id)
    await db.commit()


async def reset_password(db: AsyncSession, phone: str, otp_code: str, new_password: str) -> None:
    """Reset password after OTP verification."""
    ok = await verify_phone_otp(db, phone, otp_code, OTPPurpose.RESET_PASSWORD.value)
    if not ok:
        raise ValidationError("Invalid or expired OTP code")

    result = await db.execute(select(User).where(User.phone == phone))
    user = result.scalar_one_or_none()
    if not user:
        raise NotFoundError("User")

    user.password_hash = hash_password(new_password)
    await db.commit()

    await log_audit_event(
        action="password_reset",
        user_id=str(user.id),
        resource_type="user",
        resource_id=str(user.id),
    )


async def setup_totp(db: AsyncSession, user_id: str) -> dict:
    """Generate and store a TOTP secret, return provisioning URI."""
    result = await db.execute(
        select(User).where(User.id == uuid.UUID(user_id))
    )
    user = result.scalar_one_or_none()
    if not user:
        raise NotFoundError("User")

    secret = generate_totp_secret()
    user.totp_secret = encrypt_totp_secret(secret)
    # Don't enable yet - user must verify first
    await db.commit()

    uri = generate_totp_provisioning_uri(secret, user.phone)
    return {"provisioning_uri": uri, "secret": secret}


async def enable_totp(db: AsyncSession, user_id: str, code: str) -> None:
    """Verify TOTP code and enable 2FA."""
    result = await db.execute(
        select(User).where(User.id == uuid.UUID(user_id))
    )
    user = result.scalar_one_or_none()
    if not user or not user.totp_secret:
        raise ValidationError("TOTP not set up. Call setup first.")

    if not verify_totp(user.totp_secret, code):
        raise ValidationError("Invalid TOTP code")

    user.totp_enabled = True
    await db.commit()

    await log_audit_event(
        action="2fa_enabled",
        user_id=str(user.id),
        resource_type="user",
        resource_id=str(user.id),
    )


async def disable_totp(db: AsyncSession, user_id: str, code: str) -> None:
    """Verify TOTP and disable 2FA."""
    result = await db.execute(
        select(User).where(User.id == uuid.UUID(user_id))
    )
    user = result.scalar_one_or_none()
    if not user:
        raise NotFoundError("User")

    if not user.totp_enabled or not verify_totp(user.totp_secret, code):
        raise ValidationError("Invalid TOTP code")

    user.totp_enabled = False
    user.totp_secret = None
    await db.commit()


async def logout_user(jti: str, exp: int) -> None:
    """Blacklist the current access token."""
    now = int(datetime.now(timezone.utc).timestamp())
    ttl = max(exp - now, 0)
    if ttl > 0:
        await blacklist_token(jti, ttl)
