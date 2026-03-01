"""Medical Records API endpoints (scaffolded for future implementation)."""
from fastapi import APIRouter, Depends
from app.modules.auth.dependencies import get_current_user
from app.modules.auth.schemas import TokenPayload

router = APIRouter()


@router.get("/")
async def list_records(current_user: TokenPayload = Depends(get_current_user)):
    """[SCAFFOLD] List patient medical records."""
    return {"message": "Medical records module - coming soon", "records": []}


@router.post("/")
async def upload_record(current_user: TokenPayload = Depends(get_current_user)):
    """[SCAFFOLD] Upload a medical document."""
    return {"message": "Medical records upload - coming soon"}


@router.get("/{record_id}")
async def get_record(record_id: str, current_user: TokenPayload = Depends(get_current_user)):
    """[SCAFFOLD] Get a specific medical record."""
    return {"message": "Medical record detail - coming soon", "id": record_id}


@router.post("/{record_id}/share")
async def share_record(record_id: str, current_user: TokenPayload = Depends(get_current_user)):
    """[SCAFFOLD] Share a record with a doctor."""
    return {"message": "Record sharing - coming soon", "id": record_id}
