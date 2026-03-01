"""Security utilities: JWT, bcrypt, TOTP, Fernet encryption."""
import uuid
import secrets
import hashlib
from datetime import datetime, timedelta, timezone
from typing import Optional

from jose import JWTError, jwt
from passlib.context import CryptContext
import pyotp

from app.config import settings
from app.core.cache import cache_set, cache_exists

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto", bcrypt__rounds=12)

# ─── Password ──────────────────────────────────────────────────────────────────

def hash_password(password: str) -> str:
    return pwd_context.hash(password)


def verify_password(plain_password: str, hashed_password: str) -> bool:
    return pwd_context.verify(plain_password, hashed_password)


# ─── OTP (6-digit SMS code) ────────────────────────────────────────────────────

def generate_otp() -> str:
    """Generate a cryptographically secure 6-digit OTP."""
    return str(secrets.randbelow(900000) + 100000)


def hash_otp(otp: str) -> str:
    """Hash OTP for secure storage (not bcrypt - we need speed for verification)."""
    return hashlib.sha256(otp.encode()).hexdigest()


def verify_otp_hash(otp: str, stored_hash: str) -> bool:
    return hash_otp(otp) == stored_hash


# ─── JWT ───────────────────────────────────────────────────────────────────────

def create_access_token(
    user_id: str,
    role: str,
    two_fa_verified: bool = False,
) -> str:
    """Create a short-lived JWT access token (15 minutes)."""
    now = datetime.now(timezone.utc)
    jti = str(uuid.uuid4())
    payload = {
        "sub": user_id,
        "role": role,
        "jti": jti,
        "type": "access",
        "two_fa_verified": two_fa_verified,
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)).timestamp()),
    }
    return jwt.encode(payload, settings.SECRET_KEY, algorithm=settings.ALGORITHM)


def create_refresh_token(user_id: str, family_id: Optional[str] = None) -> tuple[str, str, str]:
    """Create a long-lived JWT refresh token.

    Returns: (token, jti, family_id)
    - family_id groups tokens for rotation attack detection.
    - If family_id is None, a new family is created.
    """
    now = datetime.now(timezone.utc)
    jti = str(uuid.uuid4())
    fam = family_id or str(uuid.uuid4())
    payload = {
        "sub": user_id,
        "jti": jti,
        "family": fam,
        "type": "refresh",
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS)).timestamp()),
    }
    token = jwt.encode(payload, settings.SECRET_KEY, algorithm=settings.ALGORITHM)
    return token, jti, fam


def decode_token(token: str) -> dict:
    """Decode and validate a JWT token. Raises JWTError on failure."""
    return jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])


async def blacklist_token(jti: str, ttl_seconds: int) -> None:
    """Blacklist a JWT by its JTI in Redis."""
    await cache_set(f"blacklist:{jti}", "1", ttl_seconds)


async def is_token_blacklisted(jti: str) -> bool:
    return await cache_exists(f"blacklist:{jti}")


# ─── Refresh token family (rotation attack detection) ─────────────────────────

async def store_refresh_token_family(family_id: str, jti: str) -> None:
    """Track the current valid JTI for a token family."""
    ttl = settings.REFRESH_TOKEN_EXPIRE_DAYS * 86400
    await cache_set(f"rt_family:{family_id}", jti, ttl)


async def invalidate_refresh_token_family(family_id: str) -> None:
    """Invalidate an entire token family (detected reuse = full logout)."""
    from app.core.cache import cache_delete
    await cache_delete(f"rt_family:{family_id}")


async def get_family_current_jti(family_id: str) -> Optional[str]:
    from app.core.cache import cache_get
    return await cache_get(f"rt_family:{family_id}")


# ─── TOTP 2FA ─────────────────────────────────────────────────────────────────

def _get_fernet():
    """Lazy-load Fernet cipher."""
    from cryptography.fernet import Fernet
    key = settings.ENCRYPTION_KEY
    if not key:
        # Dev fallback: generate ephemeral key (not persistent)
        return Fernet(Fernet.generate_key())
    # Ensure proper formatting
    if isinstance(key, str):
        key = key.encode()
    return Fernet(key)


def generate_totp_secret() -> str:
    return pyotp.random_base32()


def encrypt_totp_secret(secret: str) -> str:
    """Encrypt TOTP secret with Fernet before storing in DB."""
    fernet = _get_fernet()
    return fernet.encrypt(secret.encode()).decode()


def decrypt_totp_secret(encrypted: str) -> str:
    fernet = _get_fernet()
    return fernet.decrypt(encrypted.encode()).decode()


def verify_totp(encrypted_secret: str, code: str) -> bool:
    """Verify a 6-digit TOTP code with ±1 window drift tolerance."""
    try:
        secret = decrypt_totp_secret(encrypted_secret)
        totp = pyotp.TOTP(secret)
        return totp.verify(code, valid_window=1)
    except Exception:
        return False


def generate_totp_provisioning_uri(secret: str, user_phone: str) -> str:
    totp = pyotp.TOTP(secret)
    return totp.provisioning_uri(name=user_phone, issuer_name="TabibMa")
