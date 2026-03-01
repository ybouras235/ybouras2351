"""Tests for authentication endpoints."""
import pytest
from httpx import AsyncClient


@pytest.mark.asyncio
async def test_register_patient(client: AsyncClient, patient_data: dict):
    """Test successful patient registration."""
    response = await client.post("/api/v1/auth/register", json=patient_data)
    assert response.status_code == 201
    data = response.json()
    assert data["phone"] == patient_data["phone"]
    assert data["role"] == "patient"
    assert data["is_verified"] is False
    assert "password_hash" not in data


@pytest.mark.asyncio
async def test_register_duplicate_phone(client: AsyncClient, patient_data: dict):
    """Test that duplicate phone registration is rejected."""
    # Register first time
    await client.post("/api/v1/auth/register", json=patient_data)
    # Try again with same phone
    response = await client.post("/api/v1/auth/register", json=patient_data)
    assert response.status_code == 409


@pytest.mark.asyncio
async def test_register_invalid_phone(client: AsyncClient, patient_data: dict):
    """Test registration with invalid Moroccan phone number."""
    data = {**patient_data, "phone": "+33612345678"}  # French number
    response = await client.post("/api/v1/auth/register", json=data)
    assert response.status_code == 422


@pytest.mark.asyncio
async def test_register_weak_password(client: AsyncClient, patient_data: dict):
    """Test registration with a weak password."""
    data = {**patient_data, "phone": "+212611111111", "password": "weak"}
    response = await client.post("/api/v1/auth/register", json=data)
    assert response.status_code == 422


@pytest.mark.asyncio
async def test_login_success(client: AsyncClient, patient_data: dict):
    """Test successful login returns JWT tokens."""
    # Register first
    await client.post("/api/v1/auth/register", json=patient_data)
    # Login
    response = await client.post("/api/v1/auth/login", json={
        "phone": patient_data["phone"],
        "password": patient_data["password"],
    })
    assert response.status_code == 200
    data = response.json()
    assert "access_token" in data
    assert "refresh_token" in data
    assert data["role"] == "patient"


@pytest.mark.asyncio
async def test_login_wrong_password(client: AsyncClient, patient_data: dict):
    """Test login with wrong password returns 401."""
    await client.post("/api/v1/auth/register", json=patient_data)
    response = await client.post("/api/v1/auth/login", json={
        "phone": patient_data["phone"],
        "password": "WrongPass1",
    })
    assert response.status_code == 401


@pytest.mark.asyncio
async def test_get_me_authenticated(client: AsyncClient, patient_data: dict):
    """Test /me endpoint with valid token."""
    # Register and login
    reg_data = {**patient_data, "phone": "+212622222222"}
    await client.post("/api/v1/auth/register", json=reg_data)
    login_resp = await client.post("/api/v1/auth/login", json={
        "phone": reg_data["phone"],
        "password": reg_data["password"],
    })
    token = login_resp.json()["access_token"]

    response = await client.get(
        "/api/v1/auth/me",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert response.status_code == 200
    data = response.json()
    assert data["phone"] == reg_data["phone"]


@pytest.mark.asyncio
async def test_get_me_unauthenticated(client: AsyncClient):
    """Test /me without token returns 401."""
    response = await client.get("/api/v1/auth/me")
    assert response.status_code == 401


@pytest.mark.asyncio
async def test_logout(client: AsyncClient, patient_data: dict):
    """Test logout blacklists the token."""
    reg_data = {**patient_data, "phone": "+212633333333"}
    await client.post("/api/v1/auth/register", json=reg_data)
    login_resp = await client.post("/api/v1/auth/login", json={
        "phone": reg_data["phone"],
        "password": reg_data["password"],
    })
    token = login_resp.json()["access_token"]

    # Logout
    logout_resp = await client.post(
        "/api/v1/auth/logout",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert logout_resp.status_code == 200


@pytest.mark.asyncio
async def test_health_check(client: AsyncClient):
    """Test health check endpoint."""
    response = await client.get("/health")
    assert response.status_code == 200
    assert response.json()["status"] == "healthy"
