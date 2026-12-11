"""Every change to a request goes through here.

Each function validates, changes the rows, writes an Event for the history,
and commits once, so a change and its history entry are saved together or
not at all.
"""
from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import settings
from app.models import (
    Event, Message, MessageKind, MessageAssessment, Request, RequestStatus, Role, Task, TaskStatus, User, WaitingOn,
)


class DomainError(Exception):
    status_code = 400

    def __init__(self, message: str):
        super().__init__(message)
        self.message = message


class NotFound(DomainError):
    status_code = 404


class Conflict(DomainError):
    status_code = 409


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


# ---------- helpers ----------

def _log(db: Session, req: Request, actor: User, type_: str, **data) -> None:
    db.add(Event(request=req, actor_id=actor.id, type=type_, data=data))


def _text(value: str | None, field: str) -> str:
    value = (value or "").strip()
    if not value:
        raise DomainError(f"{field} can't be empty")
    return value


def _get_request(db: Session, request_id: int) -> Request:
    req = db.get(Request, request_id)
    if req is None:
        raise NotFound("Request not found")
    return req


def _check_version(req: Request, version: int) -> None:
    if req.version != version:
        raise Conflict("Someone else changed this request. Reload to see the latest version.")


def _require_open(req: Request) -> None:
    if req.status != RequestStatus.open:
        raise DomainError("This request is closed")


def _staff_member(db: Session, user_id: int) -> User:
    user = db.get(User, user_id)
    if user is None or user.role != Role.staff:
        raise DomainError("Choose a staff member")
    return user


# ---------- staff actions ----------

def assign(db: Session, actor: User, request_id: int, owner_id: int, reason: str | None, version: int) -> None:
    req = _get_request(db, request_id)
    _check_version(req, version)
    _require_open(req)
    new_owner = _staff_member(db, owner_id)
    previous = req.owner
    if previous is not None and previous.id == new_owner.id:
        raise DomainError(f"Already assigned to {new_owner.name}")

    # Moving someone else's work needs a reason, so they can see why later.
    taking_from_someone_else = previous is not None and previous.id != actor.id
    reason = (reason or "").strip() or None
    if taking_from_someone_else and reason is None:
        raise DomainError(f"Say why you're moving this from {previous.name}")

    req.owner_id = new_owner.id
    # Picking it yourself counts as "Got it"; otherwise the new owner must confirm.
    req.acknowledged_at = utcnow() if new_owner.id == actor.id else None
    _log(
        db, req, actor, "reassigned" if previous else "assigned",
        from_name=previous.name if previous else None, to_name=new_owner.name, reason=reason,
    )
    db.commit()


def acknowledge(db: Session, actor: User, request_id: int, version: int) -> None:
    req = _get_request(db, request_id)
    _check_version(req, version)
    _require_open(req)
    if req.owner_id != actor.id:
        raise DomainError("Only the owner can confirm they've got it")
    if req.acknowledged_at is not None:
        raise DomainError("Already confirmed")
    req.acknowledged_at = utcnow()
    _log(db, req, actor, "acknowledged")
    db.commit()


def set_due(db: Session, actor: User, request_id: int, due_at: datetime | None, version: int) -> None:
    req = _get_request(db, request_id)
    _check_version(req, version)
    _require_open(req)
    req.due_at = due_at
    _log(db, req, actor, "due_set", due_at=due_at.isoformat() if due_at else None)
    db.commit()


def add_task(db: Session, actor: User, request_id: int, description: str,
             waiting_on: WaitingOn, assignee_id: int | None) -> None:
    req = _get_request(db, request_id)
    _require_open(req)
    if req.owner_id is None:
        # Work without an accountable owner is exactly what Harbour loses track of.
        raise DomainError("Assign an owner before adding tasks")
    description = _text(description, "Task")
    assignee = _staff_member(db, assignee_id) if assignee_id else None
    db.add(Task(request=req, description=description, waiting_on=waiting_on,
                assignee_id=assignee.id if assignee else None))
    _log(db, req, actor, "task_added", task=description, waiting_on=waiting_on.value,
         assignee_name=assignee.name if assignee else None)
    db.commit()


def update_task(db: Session, actor: User, request_id: int, task_id: int,
                status: str, cancel_reason: str | None) -> None:
    task = db.get(Task, task_id)
    if task is None or task.request_id != request_id:
        raise NotFound("Task not found")
    _require_open(task.request)
    if task.status != TaskStatus.open:
        raise DomainError("This task is already finished")
    if status == "cancelled":
        task.cancel_reason = _text(cancel_reason, "Reason for cancelling")
        task.status = TaskStatus.cancelled
        _log(db, task.request, actor, "task_cancelled", task=task.description, reason=task.cancel_reason)
    else:
        task.status = TaskStatus.done
        _log(db, task.request, actor, "task_done", task=task.description)
    db.commit()


def add_staff_message(db: Session, actor: User, request_id: int, kind: str, body: str) -> None:
    req = _get_request(db, request_id)
    body = _text(body, "Message")
    db.add(Message(request=req, author_id=actor.id, kind=MessageKind(kind), body=body))
    if kind == "reply":
        # Allowed, but recorded: the owner can see a colleague answered their client.
        by_owner = req.owner_id == actor.id
        _log(db, req, actor, "replied", by_owner=by_owner,
             owner_name=None if by_owner or req.owner is None else req.owner.name)
    else:
        _log(db, req, actor, "note_added")
    db.commit()


def triage(db: Session, actor: User, message_id: int, decision: str,
           subject: str | None, owner_id: int | None) -> int:
    """Decide what an unsorted client message is. Returns the request to show next."""
    # Two staff can triage the same message or reopen its request at once.
    # Read both decisions' inputs under locks held until the action commits.
    msg = db.get(Message, message_id, with_for_update=True)
    if msg is None or msg.kind != MessageKind.client:
        raise NotFound("Message not found")
    req = db.get(Request, msg.request_id, with_for_update=True)
    # Open requests: keep the message. The one exception is a brand-new request
    # (no owner, only its opening message), which can be closed as needing no action.
    brand_new = req.status == RequestStatus.open and req.owner_id is None and len(req.messages) == 1
    if decision == "new_request" and req.status != RequestStatus.closed:
        raise DomainError("Moving a message to a new request requires a closed request")
    if decision == "no_action" and req.status != RequestStatus.closed and not brand_new:
        raise DomainError("Only a closed request or a brand-new request can be marked as no action needed")
    if decision != "new_request" and not msg.needs_triage:
        raise DomainError("This message has already been sorted")

    if decision == "no_action":
        msg.needs_triage = False
        _log(db, req, actor, "triaged", decision="no_action", message_id=msg.id)
        if brand_new:
            req.status, req.outcome = RequestStatus.closed, "No action needed"
            _log(db, req, actor, "closed", outcome=req.outcome)
        db.commit()
        return req.id

    if decision == "same_request":
        msg.needs_triage = False
        if req.status == RequestStatus.closed:
            _log(db, req, actor, "reopened", previous_outcome=req.outcome)
            req.status = RequestStatus.open
            req.outcome = None
            req.acknowledged_at = None  # the owner must confirm the reopened work
        _log(db, req, actor, "triaged", decision="same_request", message_id=msg.id)
        db.commit()
        return req.id

    # new_request: split the message into its own request, linked to the old one
    subject = _text(subject, "Subject")
    owner = _staff_member(db, owner_id) if owner_id else None
    new_req = Request(
        client_id=req.client_id, subject=subject, parent=req,
        owner_id=owner.id if owner else None,
        acknowledged_at=utcnow() if owner and owner.id == actor.id else None,
    )
    db.add(new_req)
    msg.request = new_req
    msg.needs_triage = False
    db.flush()  # gives new_req its id for the history entries
    _log(db, req, actor, "split", message_id=msg.id, new_request_id=new_req.id, subject=subject)
    _log(db, new_req, actor, "created", from_request_id=req.id)
    if owner:
        _log(db, new_req, actor, "assigned", from_name=None, to_name=owner.name, reason=None)
    db.commit()
    return new_req.id


def close(db: Session, actor: User, request_id: int, outcome: str, version: int) -> None:
    req = _get_request(db, request_id)
    _check_version(req, version)
    _require_open(req)
    outcome = _text(outcome, "Outcome")
    open_tasks = [t for t in req.tasks if t.status == TaskStatus.open]
    if open_tasks:
        n = len(open_tasks)
        raise DomainError(f"{n} task{'s' if n > 1 else ''} still open. Finish or cancel {'them' if n > 1 else 'it'} first.")
    if any(m.needs_triage for m in req.messages):
        raise DomainError("A client message on this request still needs sorting")
    req.status = RequestStatus.closed
    req.outcome = outcome
    _log(db, req, actor, "closed", outcome=outcome)
    db.commit()


# ---------- client actions ----------

def get_client_request(db: Session, client: User, request_id: int) -> Request:
    # Ownership is part of the query: another client's request is
    # indistinguishable from one that doesn't exist (404, not 403).
    req = db.scalar(select(Request).where(Request.id == request_id, Request.client_id == client.id))
    if req is None:
        raise NotFound("Request not found")
    return req


def client_create_request(db: Session, client: User, subject: str, body: str) -> int:
    req = Request(client_id=client.id, subject=_text(subject, "Subject"))
    db.add(req)
    opening = Message(request=req, author_id=client.id, kind=MessageKind.client,
                      body=_text(body, "Message"), needs_triage=True)
    db.add(opening)
    if settings.openai_api_key:
        db.flush()
        db.add(MessageAssessment(request_id=req.id, message_id=opening.id))
    _log(db, req, client, "created")
    db.commit()
    return req.id


def client_add_message(db: Session, client: User, request_id: int, body: str) -> None:
    req = get_client_request(db, client, request_id)
    # A message on a closed or unowned request needs a person to decide what
    # it is. It never reopens anything by itself.
    needs_triage = req.status == RequestStatus.closed or req.owner_id is None
    message = Message(request=req, author_id=client.id, kind=MessageKind.client,
                      body=_text(body, "Message"), needs_triage=needs_triage)
    db.add(message)
    if settings.openai_api_key and req.status == RequestStatus.closed:
        # A message on finished work: thank-you (T1) or a new question (T5)?
        db.flush()
        db.add(MessageAssessment(request_id=req.id, message_id=message.id))
    _log(db, req, client, "client_message", needs_triage=needs_triage)
    db.commit()
