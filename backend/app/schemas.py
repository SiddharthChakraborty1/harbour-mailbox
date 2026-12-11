from datetime import datetime, timezone
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.models import MessageKind, TriageLabel, RequestStatus, Role, StaffRole, TaskStatus, WaitingOn


class ORM(BaseModel):
    model_config = ConfigDict(from_attributes=True)


# ---------- Inputs ----------

class LoginIn(BaseModel):
    email: str
    password: str


class VersionIn(BaseModel):
    # The version the user's screen was showing. If the request has changed
    # since, the server refuses with 409 instead of overwriting.
    version: int


class AssignIn(VersionIn):
    owner_id: int
    reason: str | None = None


class DueIn(VersionIn):
    due_at: datetime | None

    @field_validator("due_at")
    @classmethod
    def assume_utc(cls, value: datetime | None) -> datetime | None:
        if value is not None and value.tzinfo is None:
            return value.replace(tzinfo=timezone.utc)
        return value


class CloseIn(VersionIn):
    outcome: str = Field(max_length=2000)


class TaskIn(BaseModel):
    description: str = Field(max_length=300)
    waiting_on: WaitingOn
    assignee_id: int | None = None


class TaskUpdateIn(BaseModel):
    status: Literal["done", "cancelled"]
    cancel_reason: str | None = None


class StaffMessageIn(BaseModel):
    kind: Literal["reply", "note"]
    body: str = Field(max_length=10000)


class TriageIn(BaseModel):
    decision: Literal["no_action", "same_request", "new_request"]
    subject: str | None = Field(default=None, max_length=200)
    owner_id: int | None = None


class ClientRequestIn(BaseModel):
    subject: str = Field(max_length=200)
    body: str = Field(max_length=10000)


class ClientMessageIn(BaseModel):
    body: str = Field(max_length=10000)


# ---------- Staff outputs ----------

class UserOut(ORM):
    id: int
    name: str
    email: str
    role: Role
    staff_role: StaffRole | None


class PersonOut(ORM):
    id: int
    name: str
    staff_role: StaffRole | None = None


class MessageOut(ORM):
    id: int
    kind: MessageKind
    body: str
    author: PersonOut
    needs_triage: bool
    created_at: datetime


class TaskOut(ORM):
    id: int
    description: str
    waiting_on: WaitingOn
    status: TaskStatus
    cancel_reason: str | None
    assignee: PersonOut | None
    created_at: datetime


class EventOut(ORM):
    id: int
    type: str
    data: dict
    actor: PersonOut
    created_at: datetime


class RequestLink(ORM):
    id: int
    subject: str
    status: RequestStatus


class RequestSummaryOut(BaseModel):
    triage_label: TriageLabel | None = None
    id: int
    subject: str
    status: RequestStatus
    version: int
    client: PersonOut
    owner: PersonOut | None
    due_at: datetime | None
    acknowledged_at: datetime | None
    created_at: datetime
    last_activity_at: datetime
    preview: str
    # Worked out from the data, never stored:
    needs_triage: bool
    awaiting_reply: bool
    overdue: bool
    unacknowledged: bool
    waiting_on_client: bool
    open_tasks: int
    my_tasks: list[str]


class RequestOverviewOut(RequestSummaryOut):
    unsorted_messages: bool
    outcome: str | None
    parent: RequestLink | None
    follow_ups: list[RequestLink]


class RequestDetailOut(RequestOverviewOut):
    messages: list[MessageOut]
    tasks: list[TaskOut]
    events: list[EventOut]


class CountsOut(BaseModel):
    triage: int
    mine: int
    all: int


# ---------- Client outputs ----------
# Deliberately separate models with no kind/notes/tasks/events fields, so a
# staff-only field can't reach a client even if a query is wrong.

class ClientMessageOut(BaseModel):
    id: int
    body: str
    from_harbour: bool
    author_name: str
    created_at: datetime


class ClientRequestOut(BaseModel):
    id: int
    subject: str
    status: RequestStatus
    status_label: str
    owner_name: str | None
    due_at: datetime | None
    created_at: datetime
    last_activity_at: datetime


class ClientRequestDetailOut(ClientRequestOut):
    messages: list[ClientMessageOut]
