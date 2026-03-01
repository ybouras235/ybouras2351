"""Audit logging for CNDP compliance (Loi 09-08)."""
from datetime import datetime, timezone
from typing import Any, Optional
from app.database import get_mongo_db


async def log_audit_event(
    action: str,
    user_id: Optional[str] = None,
    resource_type: Optional[str] = None,
    resource_id: Optional[str] = None,
    ip_address: Optional[str] = None,
    user_agent: Optional[str] = None,
    metadata: Optional[dict[str, Any]] = None,
) -> None:
    """Write an immutable audit log entry to MongoDB."""
    db = get_mongo_db()
    await db.audit_logs.insert_one({
        "timestamp": datetime.now(timezone.utc),
        "action": action,
        "user_id": user_id,
        "resource_type": resource_type,
        "resource_id": resource_id,
        "ip_address": ip_address,
        "user_agent": user_agent,
        "metadata": metadata or {},
    })
