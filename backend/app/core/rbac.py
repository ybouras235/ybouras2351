"""Role-Based Access Control (RBAC) for TabibMa API."""
from enum import Enum
from fastapi import Depends, HTTPException, status


class UserRole(str, Enum):
    PATIENT = "patient"
    DOCTOR = "doctor"
    ADMIN = "admin"
    PHARMACIST = "pharmacist"


# Permission → allowed roles mapping
PERMISSIONS: dict[str, list[UserRole]] = {
    # Consultations
    "consultation:book":          [UserRole.PATIENT],
    "consultation:manage":        [UserRole.DOCTOR, UserRole.ADMIN],
    "consultation:view_any":      [UserRole.ADMIN],
    # Medications
    "medication:write":           [UserRole.PATIENT],
    "medication:prescribe":       [UserRole.DOCTOR],
    # Doctors
    "doctor:manage_slots":        [UserRole.DOCTOR],
    "doctor:verify":              [UserRole.ADMIN],
    # Users
    "user:admin":                 [UserRole.ADMIN],
    # Medical records
    "record:share":               [UserRole.PATIENT],
    "record:view_shared":         [UserRole.DOCTOR],
    "record:view_own":            [UserRole.PATIENT, UserRole.DOCTOR, UserRole.ADMIN],
}


def require_roles(*roles: UserRole):
    """Dependency factory: ensure current user has one of the given roles."""
    from app.modules.auth.dependencies import get_current_user

    async def _check(current_user=Depends(get_current_user)):
        if UserRole(current_user.role) not in roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Access denied. Required roles: {[r.value for r in roles]}",
            )
        return current_user

    return _check


def require_2fa_verified():
    """Dependency: require that the JWT was issued after a 2FA verification."""
    from app.modules.auth.dependencies import get_current_user

    async def _check(current_user=Depends(get_current_user)):
        if not current_user.two_fa_verified:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="2FA verification required for this action",
            )
        return current_user

    return _check
