"""SQLAlchemy models for medication management."""
import uuid
from datetime import datetime, timezone, date, time
from sqlalchemy import (
    String, Boolean, DateTime, ForeignKey, Text, Integer, Date, Time,
    Enum as SAEnum
)
from sqlalchemy.dialects.postgresql import UUID, ARRAY
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.database import Base
import enum


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class AdherenceStatus(str, enum.Enum):
    PENDING = "pending"
    TAKEN = "taken"
    SKIPPED = "skipped"
    SNOOZED = "snoozed"


class MedicationSource(str, enum.Enum):
    MANUAL = "manual"
    PRESCRIPTION = "prescription"
    OCR = "ocr"


class Medication(Base):
    __tablename__ = "medications"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False, index=True
    )
    name_fr: Mapped[str] = mapped_column(String(200), nullable=False)
    name_ar: Mapped[str | None] = mapped_column(String(200), nullable=True)
    name_ary: Mapped[str | None] = mapped_column(String(200), nullable=True)
    dosage: Mapped[str | None] = mapped_column(String(100), nullable=True)
    dosage_unit: Mapped[str | None] = mapped_column(String(30), nullable=True)
    stock_count: Mapped[int | None] = mapped_column(Integer, nullable=True)
    stock_alert_at: Mapped[int] = mapped_column(Integer, nullable=False, default=5)
    source: Mapped[MedicationSource] = mapped_column(
        SAEnum(MedicationSource, name="medication_source"),
        nullable=False, default=MedicationSource.MANUAL
    )
    prescription_item_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), nullable=True
    )
    start_date: Mapped[date] = mapped_column(Date, nullable=False)
    end_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow
    )

    # Relationships
    reminders: Mapped[list["ReminderSchedule"]] = relationship(
        "ReminderSchedule", back_populates="medication", cascade="all, delete-orphan"
    )
    logs: Mapped[list["MedicationLog"]] = relationship(
        "MedicationLog", back_populates="medication", cascade="all, delete-orphan"
    )

    def __repr__(self) -> str:
        return f"<Medication {self.name_fr} user={self.user_id}>"


class ReminderSchedule(Base):
    __tablename__ = "reminder_schedules"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    medication_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("medications.id", ondelete="CASCADE"),
        nullable=False, index=True
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False
    )
    reminder_time: Mapped[time] = mapped_column(Time, nullable=False)
    days_of_week: Mapped[list[int]] = mapped_column(
        ARRAY(Integer), nullable=False, default=[1, 2, 3, 4, 5, 6, 7]
    )  # ISO: 1=Mon, 7=Sun
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    scheduler_job_id: Mapped[str | None] = mapped_column(String(200), nullable=True)

    # Relationship
    medication: Mapped["Medication"] = relationship("Medication", back_populates="reminders")


class MedicationLog(Base):
    __tablename__ = "medication_logs"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    medication_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("medications.id", ondelete="CASCADE"),
        nullable=False, index=True
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False
    )
    scheduled_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    taken_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    status: Mapped[AdherenceStatus] = mapped_column(
        SAEnum(AdherenceStatus, name="adherence_status"),
        nullable=False, default=AdherenceStatus.PENDING
    )
    snooze_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    # Relationship
    medication: Mapped["Medication"] = relationship("Medication", back_populates="logs")
