"""Test configuration and fixtures."""
import pytest
import pytest_asyncio
from httpx import AsyncClient, ASGITransport
from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker, AsyncSession

from app.main import app
from app.database import Base, get_db
from app.config import settings

# Use in-memory SQLite for tests (faster)
TEST_DB_URL = "sqlite+aiosqlite:///./test.db"

test_engine = create_async_engine(TEST_DB_URL, echo=False)
TestingSessionLocal = async_sessionmaker(
    test_engine, class_=AsyncSession, expire_on_commit=False
)


async def override_get_db():
    async with TestingSessionLocal() as session:
        try:
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise


app.dependency_overrides[get_db] = override_get_db


@pytest_asyncio.fixture(scope="session", autouse=True)
async def setup_database():
    """Create all tables for tests."""
    async with test_engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    yield
    async with test_engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)


@pytest_asyncio.fixture
async def client():
    """HTTP test client."""
    async with AsyncClient(
        transport=ASGITransport(app=app),
        base_url="http://test",
    ) as c:
        yield c


@pytest_asyncio.fixture
async def db_session():
    """Database session for test setup."""
    async with TestingSessionLocal() as session:
        yield session


@pytest.fixture
def patient_data():
    return {
        "phone": "+212612345678",
        "password": "TestPass1",
        "first_name": "Ahmed",
        "last_name": "Alami",
        "role": "patient",
    }


@pytest.fixture
def doctor_data():
    return {
        "phone": "+212698765432",
        "password": "DoctorPass1",
        "first_name": "Fatima",
        "last_name": "Zahra",
        "role": "doctor",
        "specialty": "Médecine générale",
        "license_number": "INPE-12345",
        "city": "Casablanca",
    }
