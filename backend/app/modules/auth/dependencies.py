"""FastAPI dependencies for authentication."""
from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from jose import JWTError
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.database import get_db
from app.modules.auth.models import User
from app.modules.auth.schemas import TokenPayload
from app.modules.auth.security import decode_token, is_token_blacklisted

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/v1/auth/login")


async def get_current_user(
    token: str = Depends(oauth2_scheme),
    db: AsyncSession = Depends(get_db),
) -> TokenPayload:
    """Validate JWT and return the decoded token payload."""
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = decode_token(token)
        user_id: str = payload.get("sub")
        jti: str = payload.get("jti")
        if not user_id or not jti:
            raise credentials_exception

        # Check token blacklist
        if await is_token_blacklisted(jti):
            raise credentials_exception

        return TokenPayload(
            sub=user_id,
            role=payload.get("role", "patient"),
            jti=jti,
            two_fa_verified=payload.get("two_fa_verified", False),
            exp=payload.get("exp", 0),
            iat=payload.get("iat", 0),
        )
    except JWTError:
        raise credentials_exception


async def get_current_active_user(
    current_user: TokenPayload = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> User:
    """Get the full User ORM object from the DB, verify it's active."""
    import uuid
    result = await db.execute(
        select(User).where(User.id == uuid.UUID(current_user.sub))
    )
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    if not user.is_active:
        raise HTTPException(status_code=403, detail="Account is deactivated")
    return user
