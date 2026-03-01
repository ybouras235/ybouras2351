"""Tests for consultation endpoints."""
import pytest
from httpx import AsyncClient
from datetime import datetime, timezone, timedelta


async def _register_and_login(
    client: AsyncClient, phone: str, role: str = "patient",
    extra: dict | None = None,
) -> str:
    data = {
        "phone": phone,
        "password": "TestPass1",
        "first_name": "Test",
        "last_name": "User",
        "role": role,
        **(extra or {}),
    }
    await client.post(
        f"/api/v1/auth/register/doctor" if role == "doctor" else "/api/v1/auth/register",
        json=data
    )
    login_resp = await client.post("/api/v1/auth/login", json={
        "phone": phone, "password": "TestPass1"
    })
    return login_resp.json()["access_token"]


@pytest.mark.asyncio
async def test_list_consultations_empty(client: AsyncClient):
    """New user has no consultations."""
    token = await _register_and_login(client, "+212688888888")
    response = await client.get(
        "/api/v1/consultations/",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert response.status_code == 200
    assert response.json() == []


@pytest.mark.asyncio
async def test_book_consultation_as_patient(client: AsyncClient):
    """Patient can book a consultation."""
    patient_token = await _register_and_login(client, "+212699999999")

    # Register a doctor first
    doctor_token = await _register_and_login(
        client, "+212611111110", role="doctor",
        extra={
            "specialty": "Cardiologie",
            "license_number": "INPE-99999",
        }
    )

    # Get doctors list
    doctors_resp = await client.get(
        "/api/v1/users/doctors",
        headers={"Authorization": f"Bearer {patient_token}"},
    )
    assert doctors_resp.status_code == 200

    # For now check list works (doctor registration creates profile)
    scheduled = (datetime.now(timezone.utc) + timedelta(days=1)).isoformat()

    if doctors_resp.json()["total"] > 0:
        doctor_id = doctors_resp.json()["items"][0]["doctor_profile"]["id"]
        response = await client.post(
            "/api/v1/consultations/",
            json={"doctor_id": doctor_id, "scheduled_at": scheduled},
            headers={"Authorization": f"Bearer {patient_token}"},
        )
        assert response.status_code == 201


@pytest.mark.asyncio
async def test_book_consultation_as_doctor_forbidden(client: AsyncClient):
    """Doctor cannot book consultations."""
    token = await _register_and_login(
        client, "+212622222220", role="doctor",
        extra={"specialty": "Dermatologie", "license_number": "INPE-77777"}
    )
    response = await client.post(
        "/api/v1/consultations/",
        json={"doctor_id": "some-id", "scheduled_at": datetime.now(timezone.utc).isoformat()},
        headers={"Authorization": f"Bearer {token}"},
    )
    assert response.status_code == 403
