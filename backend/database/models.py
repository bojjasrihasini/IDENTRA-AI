from sqlalchemy import Column, String, Boolean, DateTime, LargeBinary, Float
from datetime import datetime, timezone
from backend.database.connection import Base


class EnrolledUserModel(Base):
    __tablename__ = "enrolled_users"

    id = Column(String, primary_key=True, index=True)
    user_id = Column(String, unique=True, index=True, nullable=False)
    name = Column(String, nullable=False)
    organization = Column(String, nullable=False)
    department = Column(String, nullable=False)
    category = Column(String, nullable=False)
    environment = Column(String, nullable=False)
    consent_status = Column(String, nullable=False, default="PENDING")
    consent_timestamp = Column(DateTime, nullable=True)
    template_nonce = Column(LargeBinary, nullable=True)
    encrypted_template = Column(LargeBinary, nullable=True)
    enrolled_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class AuditLogModel(Base):
    __tablename__ = "audit_logs"

    id = Column(String, primary_key=True, index=True)
    timestamp = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    actor = Column(String, nullable=False)
    actor_role = Column(String, nullable=False)
    action = Column(String, nullable=False)
    resource = Column(String, nullable=False)
    outcome = Column(String, nullable=False)
    details = Column(String, nullable=False)


class AttendanceModel(Base):
    __tablename__ = "attendance_records"

    id = Column(String, primary_key=True, index=True)
    user_id = Column(String, index=True, nullable=False)
    environment = Column(String, nullable=False)
    department_or_course = Column(String, nullable=False)
    mask_status = Column(String, nullable=False)
    decision = Column(String, nullable=False)
    confidence = Column(Float, nullable=True)
    recorded_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
