"""Initial database schema: users, consultations, medications.

Revision ID: 001_initial_schema
Revises:
Create Date: 2026-02-28
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import UUID, JSONB, ARRAY

revision = "001_initial_schema"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    # ─── Enum types ────────────────────────────────────────────────────────────
    op.execute("CREATE TYPE user_role AS ENUM ('patient', 'doctor', 'admin', 'pharmacist')")
    op.execute("CREATE TYPE gender AS ENUM ('male', 'female', 'other')")
    op.execute("CREATE TYPE language_preference AS ENUM ('fr', 'ar', 'ary')")
    op.execute("CREATE TYPE otp_purpose AS ENUM ('verify_phone', 'reset_password', 'login_2fa')")
    op.execute("CREATE TYPE consultation_status AS ENUM ('pending', 'confirmed', 'in_progress', 'completed', 'cancelled', 'no_show')")
    op.execute("CREATE TYPE consultation_type AS ENUM ('video', 'audio', 'chat')")
    op.execute("CREATE TYPE adherence_status AS ENUM ('pending', 'taken', 'skipped', 'snoozed')")
    op.execute("CREATE TYPE medication_source AS ENUM ('manual', 'prescription', 'ocr')")

    # ─── Users ─────────────────────────────────────────────────────────────────
    op.create_table(
        "users",
        sa.Column("id", UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("phone", sa.String(20), unique=True, nullable=False),
        sa.Column("email", sa.String(255), unique=True, nullable=True),
        sa.Column("password_hash", sa.String(255), nullable=False),
        sa.Column("role", sa.Enum("patient", "doctor", "admin", "pharmacist", name="user_role"), nullable=False, server_default="patient"),
        sa.Column("first_name", sa.String(100), nullable=False),
        sa.Column("last_name", sa.String(100), nullable=False),
        sa.Column("date_of_birth", sa.Date, nullable=True),
        sa.Column("gender", sa.Enum("male", "female", "other", name="gender"), nullable=True),
        sa.Column("cin", sa.String(20), unique=True, nullable=True),
        sa.Column("language_pref", sa.Enum("fr", "ar", "ary", name="language_preference"), nullable=False, server_default="fr"),
        sa.Column("avatar_url", sa.String(500), nullable=True),
        sa.Column("is_active", sa.Boolean, nullable=False, server_default="true"),
        sa.Column("is_verified", sa.Boolean, nullable=False, server_default="false"),
        sa.Column("totp_secret", sa.String(500), nullable=True),
        sa.Column("totp_enabled", sa.Boolean, nullable=False, server_default="false"),
        sa.Column("fcm_token", sa.String(500), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("NOW()")),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("NOW()")),
    )
    op.create_index("idx_users_phone", "users", ["phone"])
    op.create_index("idx_users_role", "users", ["role"])

    # ─── Doctor profiles ────────────────────────────────────────────────────────
    op.create_table(
        "doctor_profiles",
        sa.Column("id", UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("user_id", UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, unique=True),
        sa.Column("specialty", sa.String(100), nullable=False),
        sa.Column("license_number", sa.String(50), unique=True, nullable=False),
        sa.Column("license_verified", sa.Boolean, nullable=False, server_default="false"),
        sa.Column("bio_fr", sa.Text, nullable=True),
        sa.Column("bio_ar", sa.Text, nullable=True),
        sa.Column("bio_ary", sa.Text, nullable=True),
        sa.Column("consultation_fee", sa.Numeric(10, 2), nullable=True),
        sa.Column("city", sa.String(100), nullable=True),
        sa.Column("languages", ARRAY(sa.String), nullable=False, server_default="ARRAY['fr']"),
        sa.Column("rating", sa.Numeric(3, 2), nullable=False, server_default="0.0"),
        sa.Column("total_reviews", sa.Integer, nullable=False, server_default="0"),
        sa.Column("years_experience", sa.Integer, nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("NOW()")),
    )
    op.create_index("idx_doctor_specialty", "doctor_profiles", ["specialty"])
    op.create_index("idx_doctor_city", "doctor_profiles", ["city"])

    # ─── Availability slots ─────────────────────────────────────────────────────
    op.create_table(
        "availability_slots",
        sa.Column("id", UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("doctor_id", UUID(as_uuid=True), sa.ForeignKey("doctor_profiles.id", ondelete="CASCADE"), nullable=False),
        sa.Column("start_time", sa.DateTime(timezone=True), nullable=False),
        sa.Column("end_time", sa.DateTime(timezone=True), nullable=False),
        sa.Column("is_booked", sa.Boolean, nullable=False, server_default="false"),
        sa.Column("recurrence_rule", sa.String(200), nullable=True),
    )
    op.create_index("idx_availability_doctor", "availability_slots", ["doctor_id", "start_time"])

    # ─── OTP codes ──────────────────────────────────────────────────────────────
    op.create_table(
        "otp_codes",
        sa.Column("id", UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("user_id", UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=True),
        sa.Column("phone", sa.String(20), nullable=False),
        sa.Column("code_hash", sa.String(255), nullable=False),
        sa.Column("purpose", sa.Enum("verify_phone", "reset_password", "login_2fa", name="otp_purpose"), nullable=False),
        sa.Column("is_used", sa.Boolean, nullable=False, server_default="false"),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("NOW()")),
    )
    op.create_index("idx_otp_phone", "otp_codes", ["phone"])

    # ─── Consultations ──────────────────────────────────────────────────────────
    op.create_table(
        "consultations",
        sa.Column("id", UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("patient_id", UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("doctor_id", UUID(as_uuid=True), sa.ForeignKey("doctor_profiles.id", ondelete="CASCADE"), nullable=False),
        sa.Column("slot_id", UUID(as_uuid=True), sa.ForeignKey("availability_slots.id"), nullable=True),
        sa.Column("status", sa.Enum("pending", "confirmed", "in_progress", "completed", "cancelled", "no_show", name="consultation_status"), nullable=False, server_default="pending"),
        sa.Column("consultation_type", sa.Enum("video", "audio", "chat", name="consultation_type"), nullable=False, server_default="video"),
        sa.Column("chief_complaint", sa.Text, nullable=True),
        sa.Column("scheduled_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("ended_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("duration_seconds", sa.Integer, nullable=True),
        sa.Column("room_token", sa.String(500), nullable=True),
        sa.Column("cancelled_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("cancel_reason", sa.String(255), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("NOW()")),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("NOW()")),
    )
    op.create_index("idx_consultations_patient", "consultations", ["patient_id", "scheduled_at"])
    op.create_index("idx_consultations_doctor", "consultations", ["doctor_id", "scheduled_at"])

    # ─── Prescriptions ──────────────────────────────────────────────────────────
    op.create_table(
        "prescriptions",
        sa.Column("id", UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("consultation_id", UUID(as_uuid=True), sa.ForeignKey("consultations.id", ondelete="CASCADE"), nullable=False, unique=True),
        sa.Column("doctor_id", UUID(as_uuid=True), sa.ForeignKey("doctor_profiles.id"), nullable=False),
        sa.Column("patient_id", UUID(as_uuid=True), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("items", JSONB, nullable=False, server_default="'[]'::jsonb"),
        sa.Column("valid_until", sa.DateTime(timezone=True), nullable=True),
        sa.Column("signature_hash", sa.String(500), nullable=True),
        sa.Column("pdf_url", sa.String(500), nullable=True),
        sa.Column("issued_at", sa.DateTime(timezone=True), server_default=sa.text("NOW()")),
    )

    # ─── Consultation reviews ────────────────────────────────────────────────────
    op.create_table(
        "consultation_reviews",
        sa.Column("id", UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("consultation_id", UUID(as_uuid=True), sa.ForeignKey("consultations.id", ondelete="CASCADE"), nullable=False, unique=True),
        sa.Column("patient_id", UUID(as_uuid=True), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("doctor_id", UUID(as_uuid=True), sa.ForeignKey("doctor_profiles.id"), nullable=False),
        sa.Column("rating", sa.Integer, nullable=False),
        sa.Column("comment", sa.Text, nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("NOW()")),
    )

    # ─── Medications ─────────────────────────────────────────────────────────────
    op.create_table(
        "medications",
        sa.Column("id", UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("user_id", UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("name_fr", sa.String(200), nullable=False),
        sa.Column("name_ar", sa.String(200), nullable=True),
        sa.Column("name_ary", sa.String(200), nullable=True),
        sa.Column("dosage", sa.String(100), nullable=True),
        sa.Column("dosage_unit", sa.String(30), nullable=True),
        sa.Column("stock_count", sa.Integer, nullable=True),
        sa.Column("stock_alert_at", sa.Integer, nullable=False, server_default="5"),
        sa.Column("source", sa.Enum("manual", "prescription", "ocr", name="medication_source"), nullable=False, server_default="manual"),
        sa.Column("prescription_item_id", UUID(as_uuid=True), nullable=True),
        sa.Column("start_date", sa.Date, nullable=False),
        sa.Column("end_date", sa.Date, nullable=True),
        sa.Column("is_active", sa.Boolean, nullable=False, server_default="true"),
        sa.Column("notes", sa.Text, nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("NOW()")),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("NOW()")),
    )
    op.create_index("idx_medications_user", "medications", ["user_id", "is_active"])

    # ─── Reminder schedules ──────────────────────────────────────────────────────
    op.create_table(
        "reminder_schedules",
        sa.Column("id", UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("medication_id", UUID(as_uuid=True), sa.ForeignKey("medications.id", ondelete="CASCADE"), nullable=False),
        sa.Column("user_id", UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("reminder_time", sa.Time, nullable=False),
        sa.Column("days_of_week", ARRAY(sa.Integer), nullable=False, server_default="ARRAY[1,2,3,4,5,6,7]"),
        sa.Column("is_active", sa.Boolean, nullable=False, server_default="true"),
        sa.Column("scheduler_job_id", sa.String(200), nullable=True),
    )
    op.create_index("idx_reminders_medication", "reminder_schedules", ["medication_id"])

    # ─── Medication logs ─────────────────────────────────────────────────────────
    op.create_table(
        "medication_logs",
        sa.Column("id", UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("medication_id", UUID(as_uuid=True), sa.ForeignKey("medications.id", ondelete="CASCADE"), nullable=False),
        sa.Column("user_id", UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("scheduled_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("taken_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("status", sa.Enum("pending", "taken", "skipped", "snoozed", name="adherence_status"), nullable=False, server_default="pending"),
        sa.Column("snooze_count", sa.SmallInteger, nullable=False, server_default="0"),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("NOW()")),
    )
    op.create_index("idx_med_logs_user_date", "medication_logs", ["user_id", "scheduled_at"])


def downgrade() -> None:
    op.drop_table("medication_logs")
    op.drop_table("reminder_schedules")
    op.drop_table("medications")
    op.drop_table("consultation_reviews")
    op.drop_table("prescriptions")
    op.drop_table("consultations")
    op.drop_table("otp_codes")
    op.drop_table("availability_slots")
    op.drop_table("doctor_profiles")
    op.drop_table("users")
    op.execute("DROP TYPE IF EXISTS adherence_status")
    op.execute("DROP TYPE IF EXISTS medication_source")
    op.execute("DROP TYPE IF EXISTS consultation_status")
    op.execute("DROP TYPE IF EXISTS consultation_type")
    op.execute("DROP TYPE IF EXISTS otp_purpose")
    op.execute("DROP TYPE IF EXISTS language_preference")
    op.execute("DROP TYPE IF EXISTS gender")
    op.execute("DROP TYPE IF EXISTS user_role")
