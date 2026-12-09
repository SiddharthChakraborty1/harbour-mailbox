"""Turn database rows into API responses, including the worked-out states."""
from datetime import datetime

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Message, MessageKind, Request, RequestStatus, TaskStatus, WaitingOn
from app.schemas import (
    ClientMessageOut, ClientRequestDetailOut, ClientRequestOut, EventOut, MessageOut, PersonOut,
    RequestDetailOut, RequestLink, RequestSummaryOut, TaskOut,
)


def _states(req: Request, now: datetime) -> dict:
    is_open = req.status == RequestStatus.open
    open_tasks = [t for t in req.tasks if t.status == TaskStatus.open]
    visible = [m for m in req.messages if m.kind != MessageKind.note]
    return {
        # The client spoke last and nobody has replied yet.
        "awaiting_reply": bool(is_open and visible and visible[-1].kind == MessageKind.client),
        "needs_triage": any(m.needs_triage for m in req.messages) or (is_open and req.owner_id is None),
        "overdue": bool(is_open and req.due_at and req.due_at < now),
        "unacknowledged": bool(is_open and req.owner_id and req.acknowledged_at is None),
        "waiting_on_client": bool(is_open and open_tasks
                                  and all(t.waiting_on == WaitingOn.client for t in open_tasks)),
        "open_tasks": len(open_tasks),
    }


def staff_summary(req: Request, now: datetime, viewer_id: int) -> RequestSummaryOut:
    last = req.messages[-1] if req.messages else None
    last_client = next((m for m in reversed(req.messages) if m.kind == MessageKind.client), None)
    return RequestSummaryOut(
        id=req.id, subject=req.subject, status=req.status, version=req.version,
        client=PersonOut.model_validate(req.client),
        owner=PersonOut.model_validate(req.owner) if req.owner else None,
        due_at=req.due_at, acknowledged_at=req.acknowledged_at, created_at=req.created_at,
        last_activity_at=last.created_at if last else req.created_at,
        preview=(last_client.body[:140] if last_client else ""),
        # Open tasks a colleague handed to the person looking at the list.
        my_tasks=[t.description for t in req.tasks
                  if t.status == TaskStatus.open and t.assignee_id == viewer_id],
        **_states(req, now),
    )


def staff_detail(db: Session, req: Request, now: datetime, viewer_id: int) -> RequestDetailOut:
    follow_ups = db.scalars(
        select(Request).where(Request.parent_request_id == req.id).order_by(Request.created_at)
    ).all()
    return RequestDetailOut(
        **staff_summary(req, now, viewer_id).model_dump(),
        outcome=req.outcome,
        parent=RequestLink.model_validate(req.parent) if req.parent else None,
        follow_ups=[RequestLink.model_validate(r) for r in follow_ups],
        messages=[MessageOut.model_validate(m) for m in req.messages],
        tasks=[TaskOut.model_validate(t) for t in req.tasks],
        events=[EventOut.model_validate(e) for e in req.events],
    )


def _client_status_label(req: Request) -> str:
    if req.status == RequestStatus.closed:
        return "Closed"
    if req.owner is None:
        return "Received, we'll assign someone shortly"
    return f"With {req.owner.name}"


def client_summary(req: Request) -> ClientRequestOut:
    # Only client-visible messages count, so a staff note doesn't even move
    # the "last activity" time the client sees.
    visible = [m for m in req.messages if m.kind != MessageKind.note]
    return ClientRequestOut(
        id=req.id, subject=req.subject, status=req.status,
        status_label=_client_status_label(req),
        owner_name=req.owner.name if req.owner else None,
        due_at=req.due_at if req.status == RequestStatus.open else None,
        created_at=req.created_at,
        last_activity_at=visible[-1].created_at if visible else req.created_at,
    )


def client_detail(db: Session, req: Request) -> ClientRequestDetailOut:
    # Notes are excluded in the query itself, not filtered later.
    messages = db.scalars(
        select(Message)
        .where(Message.request_id == req.id, Message.kind != MessageKind.note)
        .order_by(Message.created_at)
    ).all()
    return ClientRequestDetailOut(
        **client_summary(req).model_dump(),
        messages=[
            ClientMessageOut(
                id=m.id, body=m.body, created_at=m.created_at,
                from_harbour=m.kind == MessageKind.reply,
                author_name="You" if m.kind == MessageKind.client else m.author.name,
            )
            for m in messages
        ],
    )
