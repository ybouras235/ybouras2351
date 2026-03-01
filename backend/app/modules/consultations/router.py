"""Consultations API endpoints."""
from typing import Optional
from fastapi import APIRouter, Depends, Query, WebSocket, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.modules.auth.dependencies import get_current_user, get_current_active_user
from app.modules.auth.schemas import TokenPayload
from app.modules.auth.models import User
from app.modules.consultations import service
from app.modules.consultations.schemas import (
    ConsultationCreateRequest, ConsultationResponse,
    ConsultationStatusUpdate, ConsultationNotesRequest,
    PrescriptionCreateRequest, PrescriptionResponse,
    ReviewCreateRequest, VideoTokenResponse,
)
from app.modules.consultations.webrtc import handle_signaling
from app.core.rbac import UserRole, require_roles

router = APIRouter()


@router.post("/", response_model=ConsultationResponse, status_code=status.HTTP_201_CREATED)
async def book_consultation(
    data: ConsultationCreateRequest,
    db: AsyncSession = Depends(get_db),
    current_user: TokenPayload = Depends(require_roles(UserRole.PATIENT)),
):
    """Patient: book a new consultation."""
    consultation = await service.create_consultation(db, current_user.sub, data)
    return ConsultationResponse.model_validate(consultation)


@router.get("/", response_model=list[ConsultationResponse])
async def list_consultations(
    status: Optional[str] = Query(None),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
    current_user: TokenPayload = Depends(get_current_user),
):
    """List consultations for the authenticated user (patient or doctor)."""
    consultations = await service.get_consultations(
        db, current_user.sub, current_user.role, status, page, page_size
    )
    return [ConsultationResponse.model_validate(c) for c in consultations]


@router.get("/{consultation_id}", response_model=ConsultationResponse)
async def get_consultation(
    consultation_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: TokenPayload = Depends(get_current_user),
):
    """Get consultation detail."""
    consultation = await service.get_consultation_by_id(
        db, consultation_id, current_user.sub, current_user.role
    )
    return ConsultationResponse.model_validate(consultation)


@router.patch("/{consultation_id}", response_model=ConsultationResponse)
async def update_consultation(
    consultation_id: str,
    data: ConsultationStatusUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: TokenPayload = Depends(get_current_user),
):
    """Update consultation status (confirm, cancel, complete)."""
    consultation = await service.update_consultation_status(
        db, consultation_id, current_user.sub, current_user.role, data
    )
    return ConsultationResponse.model_validate(consultation)


@router.get("/{consultation_id}/token", response_model=VideoTokenResponse)
async def get_video_token(
    consultation_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: TokenPayload = Depends(get_current_user),
):
    """Generate a WebRTC room token for a consultation."""
    result = await service.generate_video_token(
        db, consultation_id, current_user.sub, current_user.role
    )
    return VideoTokenResponse(**result)


@router.post("/{consultation_id}/notes")
async def save_notes(
    consultation_id: str,
    data: ConsultationNotesRequest,
    current_user: TokenPayload = Depends(require_roles(UserRole.DOCTOR)),
):
    """Doctor: save SOAP consultation notes."""
    notes = await service.save_consultation_notes(
        consultation_id, current_user.sub, data
    )
    return {"message": "Notes saved", "consultation_id": consultation_id}


@router.post("/{consultation_id}/prescription", response_model=PrescriptionResponse)
async def create_prescription(
    consultation_id: str,
    data: PrescriptionCreateRequest,
    db: AsyncSession = Depends(get_db),
    current_user: TokenPayload = Depends(require_roles(UserRole.DOCTOR)),
):
    """Doctor: create an electronic prescription."""
    prescription = await service.create_prescription(
        db, consultation_id, current_user.sub, data
    )
    return PrescriptionResponse.model_validate(prescription)


@router.post("/{consultation_id}/review")
async def submit_review(
    consultation_id: str,
    data: ReviewCreateRequest,
    db: AsyncSession = Depends(get_db),
    current_user: TokenPayload = Depends(require_roles(UserRole.PATIENT)),
):
    """Patient: submit a rating and review after consultation."""
    review = await service.create_review(db, consultation_id, current_user.sub, data)
    return {"message": "Review submitted", "rating": review.rating}


# ─── WebSocket signaling ────────────────────────────────────────────────────────

@router.websocket("/ws/{room_id}")
async def websocket_signaling(
    websocket: WebSocket,
    room_id: str,
    token: str,  # Query parameter for auth
):
    """WebRTC signaling WebSocket endpoint.
    Connect with: ws://host/api/v1/consultations/ws/{room_id}?token=<jwt>
    """
    # Validate token
    from app.modules.auth.security import decode_token
    from jose import JWTError
    try:
        payload = decode_token(token)
        user_id = payload.get("sub", "unknown")
    except JWTError:
        await websocket.close(code=4001, reason="Unauthorized")
        return

    await handle_signaling(websocket, room_id, user_id)
