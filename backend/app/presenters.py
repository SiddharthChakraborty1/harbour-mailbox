"""Turn database rows into API responses, including the worked-out states."""
from datetime import datetime

from sqlalchemy import exists, func, select
from sqlalchemy.dialects.postgresql import aggregate_order_by
from sqlalchemy.orm import Session, joinedload

from app.config import settings
from app.models import Message, MessageKind, MessageAssessment, Request, RequestStatus, Task, TaskStatus, WaitingOn
from app.schemas import (
    ClientMessageOut, ClientRequestDetailOut, ClientRequestOut, PersonOut,
    RequestOverviewOut, RequestLink, RequestSummaryOut,
)


def staff_summary_query(viewer_id: int):
    # Project just the values the inbox displays. Message bodies, task rows
    # and audit events are fetched only by their respective detail routes.
    def latest_message(column, *conditions):
        return (select(column).where(Message.request_id == Request.id, *conditions)
                .order_by(Message.created_at.desc(), Message.id.desc()).limit(1).scalar_subquery())

    def open_tasks(column, *conditions):
        return (select(column).where(Task.request_id == Request.id, Task.status == TaskStatus.open,
                                     *conditions).scalar_subquery())

    return select(
        Request,
        # AI classification of the newest message still waiting to be sorted.
        select(MessageAssessment.label).join(Message, Message.id == MessageAssessment.message_id)
        .where(Message.request_id == Request.id, Message.needs_triage.is_(True))
        .order_by(MessageAssessment.message_id.desc()).limit(1).scalar_subquery().label("triage_label"),
        latest_message(Message.created_at).label("last_activity"),
        latest_message(func.substr(Message.body, 1, 140), Message.kind == MessageKind.client).label("preview"),
        latest_message(Message.kind, Message.kind != MessageKind.note).label("last_visible_kind"),
        exists().where(Message.request_id == Request.id, Message.needs_triage.is_(True)).label("unsorted"),
        open_tasks(func.count(Task.id)).label("open_tasks"),
        open_tasks(func.count(Task.id), Task.waiting_on == WaitingOn.us).label("team_tasks"),
        open_tasks(func.array_agg(aggregate_order_by(Task.description, Task.created_at, Task.id)),
                   Task.assignee_id == viewer_id).label("my_tasks"),
    ).options(joinedload(Request.client), joinedload(Request.owner))


def staff_summary(row, now: datetime) -> RequestSummaryOut:
    req = row[0]
    is_open = req.status == RequestStatus.open
    return RequestSummaryOut(
        # Hidden when this server has no AI key, e.g. seeded jobs nobody will process.
        triage_label=row.triage_label if settings.openai_api_key else None,
        id=req.id, subject=req.subject, status=req.status, version=req.version,
        client=PersonOut.model_validate(req.client),
        owner=PersonOut.model_validate(req.owner) if req.owner else None,
        due_at=req.due_at, acknowledged_at=req.acknowledged_at, created_at=req.created_at,
        last_activity_at=row.last_activity or req.created_at, preview=row.preview or "",
        my_tasks=row.my_tasks or [], open_tasks=row.open_tasks,
        awaiting_reply=is_open and row.last_visible_kind == MessageKind.client,
        needs_triage=row.unsorted or (is_open and req.owner_id is None),
        overdue=bool(is_open and req.due_at and req.due_at < now),
        unacknowledged=is_open and req.owner_id is not None and req.acknowledged_at is None,
        waiting_on_client=is_open and row.open_tasks > 0 and row.team_tasks == 0,
    )


def staff_overview(db: Session, row, now: datetime) -> RequestOverviewOut:
    req = row[0]
    follow_ups = db.scalars(
        select(Request).where(Request.parent_request_id == req.id).order_by(Request.created_at)
    ).all()
    return RequestOverviewOut(
        **staff_summary(row, now).model_dump(), unsorted_messages=row.unsorted,
        outcome=req.outcome,
        parent=RequestLink.model_validate(req.parent) if req.parent else None,
        follow_ups=[RequestLink.model_validate(r) for r in follow_ups],
    )


def _client_status_label(req: Request) -> str:
    if req.status == RequestStatus.closed:
        return "Closed"
    if req.owner is None:
        return "Received, we'll assign someone shortly"
    return f"With {req.owner.name}"


def client_summary_query():
    last_activity = (select(func.max(Message.created_at))
                     .where(Message.request_id == Request.id, Message.kind != MessageKind.note)
                     .scalar_subquery())
    return select(Request, last_activity).options(joinedload(Request.owner))


def client_summary(req: Request, last_activity: datetime | None) -> ClientRequestOut:
    # Only client-visible messages count, so a staff note doesn't even move
    # the "last activity" time the client sees.
    return ClientRequestOut(
        id=req.id, subject=req.subject, status=req.status,
        status_label=_client_status_label(req),
        owner_name=req.owner.name if req.owner else None,
        due_at=req.due_at if req.status == RequestStatus.open else None,
        created_at=req.created_at,
        last_activity_at=last_activity or req.created_at,
    )


def client_detail(db: Session, req: Request) -> ClientRequestDetailOut:
    # Notes are excluded in the query itself, not filtered later.
    messages = db.scalars(
        select(Message)
        .where(Message.request_id == req.id, Message.kind != MessageKind.note)
        .options(joinedload(Message.author)).order_by(Message.created_at, Message.id)
    ).all()
    return ClientRequestDetailOut(
        **client_summary(req, messages[-1].created_at if messages else None).model_dump(),
        messages=[
            ClientMessageOut(
                id=m.id, body=m.body, created_at=m.created_at,
                from_harbour=m.kind == MessageKind.reply,
                author_name="You" if m.kind == MessageKind.client else m.author.name,
            )
            for m in messages
        ],
    )
