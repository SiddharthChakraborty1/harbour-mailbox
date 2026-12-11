import enum
from datetime import datetime

from sqlalchemy import Boolean, DateTime, Enum, ForeignKey, Integer, String, Text, func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base


# ---------- Enums (stored as text with a CHECK constraint) ----------

class Role(str, enum.Enum):
    staff = "staff"
    client = "client"


class StaffRole(str, enum.Enum):
    adviser = "adviser"
    associate = "associate"


class RequestStatus(str, enum.Enum):
    open = "open"
    closed = "closed"


class MessageKind(str, enum.Enum):
    client = "client"   # written by the client
    reply = "reply"     # staff to client
    note = "note"       # staff only, never returned to clients


class WaitingOn(str, enum.Enum):
    us = "us"
    client = "client"


class TaskStatus(str, enum.Enum):
    open = "open"
    done = "done"
    cancelled = "cancelled"


class TriageLabel(str, enum.Enum):
    pending = "pending"
    requires_attention = "requires_attention"
    no_action_needed = "no_action_needed"
    needs_review = "needs_review"
    skipped = "skipped"
    unavailable = "unavailable"


def db_enum(enum_cls):
    # VARCHAR + CHECK instead of a native Postgres ENUM type:
    # adding a value later is a simple migration, not ALTER TYPE.
    return Enum(enum_cls, native_enum=False, length=20, validate_strings=True)


def created_at_column():
    return mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)


# ---------- Tables ----------

class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(100))
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    role: Mapped[Role] = mapped_column(db_enum(Role))
    staff_role: Mapped[StaffRole | None] = mapped_column(db_enum(StaffRole), nullable=True)


class Request(Base):
    __tablename__ = "requests"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    client_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    subject: Mapped[str] = mapped_column(String(200))
    status: Mapped[RequestStatus] = mapped_column(
        db_enum(RequestStatus), default=RequestStatus.open, index=True
    )
    owner_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True, index=True)
    acknowledged_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    due_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    outcome: Mapped[str | None] = mapped_column(Text, nullable=True)
    parent_request_id: Mapped[int | None] = mapped_column(
        ForeignKey("requests.id"), nullable=True, index=True
    )
    version: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    created_at: Mapped[datetime] = created_at_column()

    client: Mapped[User] = relationship(foreign_keys=[client_id])
    owner: Mapped[User | None] = relationship(foreign_keys=[owner_id])
    parent: Mapped["Request | None"] = relationship(remote_side=[id])
    messages: Mapped[list["Message"]] = relationship(
        back_populates="request", order_by="Message.created_at"
    )
    tasks: Mapped[list["Task"]] = relationship(
        back_populates="request", order_by="Task.created_at"
    )
    events: Mapped[list["Event"]] = relationship(
        back_populates="request", order_by="Event.created_at"
    )

    # Optimistic locking: every UPDATE adds "WHERE version = <loaded value>"
    # and bumps it. If another save got there first, 0 rows match and
    # SQLAlchemy raises StaleDataError instead of silently overwriting.
    __mapper_args__ = {"version_id_col": version}


class Message(Base):
    __tablename__ = "messages"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    request_id: Mapped[int] = mapped_column(ForeignKey("requests.id"), index=True)
    author_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    kind: Mapped[MessageKind] = mapped_column(db_enum(MessageKind))
    body: Mapped[str] = mapped_column(Text)
    needs_triage: Mapped[bool] = mapped_column(Boolean, default=False, index=True)
    created_at: Mapped[datetime] = created_at_column()

    request: Mapped[Request] = relationship(back_populates="messages")
    author: Mapped[User] = relationship()


class MessageAssessment(Base):
    """AI classification of one client message that needs sorting: the opening
    message of a new request, or a message that arrived on a closed request."""
    __tablename__ = "message_assessments"

    message_id: Mapped[int] = mapped_column(ForeignKey("messages.id", ondelete="CASCADE"), primary_key=True)
    request_id: Mapped[int] = mapped_column(ForeignKey("requests.id", ondelete="CASCADE"), index=True)
    label: Mapped[TriageLabel] = mapped_column(db_enum(TriageLabel), default=TriageLabel.pending)
    attempts: Mapped[int] = mapped_column(default=0)
    available_at: Mapped[datetime] = created_at_column()


class Task(Base):
    __tablename__ = "tasks"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    request_id: Mapped[int] = mapped_column(ForeignKey("requests.id"), index=True)
    description: Mapped[str] = mapped_column(String(300))
    waiting_on: Mapped[WaitingOn] = mapped_column(db_enum(WaitingOn))
    assignee_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    status: Mapped[TaskStatus] = mapped_column(db_enum(TaskStatus), default=TaskStatus.open)
    cancel_reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = created_at_column()

    request: Mapped[Request] = relationship(back_populates="tasks")
    assignee: Mapped[User | None] = relationship()


class Event(Base):
    """Append-only history. The app never updates or deletes these rows."""

    __tablename__ = "events"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    request_id: Mapped[int] = mapped_column(ForeignKey("requests.id"), index=True)
    actor_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    type: Mapped[str] = mapped_column(String(40))
    data: Mapped[dict] = mapped_column(JSONB, default=dict)
    created_at: Mapped[datetime] = created_at_column()

    request: Mapped[Request] = relationship(back_populates="events")
    actor: Mapped[User] = relationship()
