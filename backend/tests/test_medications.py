"""Tests for medication endpoints."""
import pytest
from httpx import AsyncClient
from datetime import date


async def _register_and_login(client: AsyncClient, phone: str, password: str = "TestPass1") -> str:
    """Helper: register a patient and return access token."""
    await client.post("/api/v1/auth/register", json={
        "phone": phone,
        "password": password,
        "first_name": "Test",
        "last_name": "User",
        "role": "patient",
    })
    login_resp = await client.post("/api/v1/auth/login", json={
        "phone": phone, "password": password
    })
    return login_resp.json()["access_token"]


@pytest.mark.asyncio
async def test_create_medication(client: AsyncClient):
    """Test adding a new medication."""
    token = await _register_and_login(client, "+212644444444")
    response = await client.post(
        "/api/v1/medications/",
        json={
            "name_fr": "Paracétamol",
            "name_ar": "باراسيتامول",
            "dosage": "500",
            "dosage_unit": "mg",
            "start_date": str(date.today()),
            "reminders": [{"reminder_time": "08:00:00", "days_of_week": [1, 2, 3, 4, 5]}],
        },
        headers={"Authorization": f"Bearer {token}"},
    )
    assert response.status_code == 201
    data = response.json()
    assert data["name_fr"] == "Paracétamol"
    assert len(data["reminders"]) == 1


@pytest.mark.asyncio
async def test_list_medications(client: AsyncClient):
    """Test listing user medications."""
    token = await _register_and_login(client, "+212655555555")
    # Add a medication
    await client.post(
        "/api/v1/medications/",
        json={"name_fr": "Ibuprofène", "start_date": str(date.today())},
        headers={"Authorization": f"Bearer {token}"},
    )
    # List
    response = await client.get(
        "/api/v1/medications/",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert response.status_code == 200
    assert len(response.json()) >= 1


@pytest.mark.asyncio
async def test_today_reminders(client: AsyncClient):
    """Test getting today's reminders."""
    token = await _register_and_login(client, "+212666666666")
    response = await client.get(
        "/api/v1/medications/reminders/today",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert response.status_code == 200
    assert isinstance(response.json(), list)


@pytest.mark.asyncio
async def test_log_adherence(client: AsyncClient):
    """Test logging medication taken."""
    token = await _register_and_login(client, "+212677777777")
    # Create medication
    med_resp = await client.post(
        "/api/v1/medications/",
        json={"name_fr": "Metformine", "start_date": str(date.today())},
        headers={"Authorization": f"Bearer {token}"},
    )
    med_id = med_resp.json()["id"]

    # Log taken
    response = await client.post(
        "/api/v1/medications/adherence",
        json={
            "medication_id": med_id,
            "scheduled_at": "2026-02-28T08:00:00Z",
            "status": "taken",
        },
        headers={"Authorization": f"Bearer {token}"},
    )
    assert response.status_code == 200
    assert response.json()["status"] == "taken"
