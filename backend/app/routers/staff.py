from typing import Literal

from fastapi import APIRouter, Depends
from sqlalchemy import and_, exists, func, or_, select
from sqlalchemy.orm import Session, selectinload

from app import services
from app.db import get_db
from app.deps import staff_user
from app.models import Event, Message, Request, RequestStatus, Role, Task, TaskStatus, User
from app.presenters import staff_detail, staff_summary
from app.schemas import (
    AssignIn, CloseIn, CountsOut, DueIn, PersonOut, RequestDetailOut, RequestSummaryOut,
    StaffMessageIn, TaskIn, TaskUpdateIn, TriageIn, VersionIn,
)

router = APIRouter(prefix="/staff", tags=["staff"])

View = Literal["triage", "mine", "all", "closed"]

NEEDS_TRIAGE = or_(
    and_(Request.status == RequestStatus.open, Request.owner_id.is_(None)),
    exists().where(Message.request_id == Request.id, Message.needs_triage.is_(True)),
)


def _view_filter(view: View, user: User):
    if view == "triage":
        return NEEDS_TRIAGE
    if view == "mine":
        # Requests I own, plus requests where a colleague gave me a task.
        has_my_task = exists().where(
            Task.request_id == Request.id, Task.assignee_id == user.id, Task.status == TaskStatus.open
        )
        return and_(Request.status == RequestStatus.open, or_(Request.owner_id == user.id, has_my_task))
    if view == "all":
        return Request.status == RequestStatus.open
    return Request.status == RequestStatus.closed


def _load_detail(db: Session, request_id: int, now, viewer: User) -> RequestDetailOut:
    db.expire_all()  # make sure we read what was just committed
    req = db.scalar(
        select(Request).where(Request.id == request_id).options(
            selectinload(Request.client), selectinload(Request.owner), selectinload(Request.parent),
            selectinload(Request.messages).selectinload(Message.author),
            selectinload(Request.tasks).selectinload(Task.assignee),
            selectinload(Request.events).selectinload(Event.actor),
        )
    )
    if req is None:
        raise services.NotFound("Request not found")
    return staff_detail(db, req, now, viewer.id)


@router.get("/users", response_model=list[PersonOut])
def list_staff(db: Session = Depends(get_db), _: User = Depends(staff_user)):
    return db.scalars(select(User).where(User.role == Role.staff).order_by(User.name)).all()


@router.get("/requests", response_model=list[RequestSummaryOut])
def list_requests(view: View = "all", db: Session = Depends(get_db), user: User = Depends(staff_user)):
    query = (
        select(Request)
        .where(_view_filter(view, user))
        # selectinload: one extra query per relationship for the whole list,
        # instead of one per request (the N+1 problem).
        .options(selectinload(Request.client), selectinload(Request.owner),
                 selectinload(Request.messages), selectinload(Request.tasks))
    )
    if view == "closed":
        query = query.order_by(Request.created_at.desc()).limit(100)
    now = services.utcnow()
    summaries = [staff_summary(r, now, user.id) for r in db.scalars(query).all()]
    if view != "closed":
        # Earliest promise first (overdue rises to the top); no due date last.
        summaries.sort(key=lambda s: (s.due_at is None, s.due_at or s.created_at, s.created_at))
    return summaries


@router.get("/requests/counts", response_model=CountsOut)
def counts(db: Session = Depends(get_db), user: User = Depends(staff_user)):
    def count(view: View) -> int:
        return db.scalar(select(func.count()).select_from(Request).where(_view_filter(view, user)))
    return CountsOut(triage=count("triage"), mine=count("mine"), all=count("all"))


@router.get("/requests/{request_id}", response_model=RequestDetailOut)
def get_request(request_id: int, db: Session = Depends(get_db), user: User = Depends(staff_user)):
    return _load_detail(db, request_id, services.utcnow(), user)


@router.post("/requests/{request_id}/assign", response_model=RequestDetailOut)
def assign(request_id: int, body: AssignIn, db: Session = Depends(get_db), user: User = Depends(staff_user)):
    services.assign(db, user, request_id, body.owner_id, body.reason, body.version)
    return _load_detail(db, request_id, services.utcnow(), user)


@router.post("/requests/{request_id}/acknowledge", response_model=RequestDetailOut)
def acknowledge(request_id: int, body: VersionIn, db: Session = Depends(get_db), user: User = Depends(staff_user)):
    services.acknowledge(db, user, request_id, body.version)
    return _load_detail(db, request_id, services.utcnow(), user)


@router.post("/requests/{request_id}/due", response_model=RequestDetailOut)
def set_due(request_id: int, body: DueIn, db: Session = Depends(get_db), user: User = Depends(staff_user)):
    services.set_due(db, user, request_id, body.due_at, body.version)
    return _load_detail(db, request_id, services.utcnow(), user)


@router.post("/requests/{request_id}/tasks", response_model=RequestDetailOut)
def add_task(request_id: int, body: TaskIn, db: Session = Depends(get_db), user: User = Depends(staff_user)):
    services.add_task(db, user, request_id, body.description, body.waiting_on, body.assignee_id)
    return _load_detail(db, request_id, services.utcnow(), user)


@router.patch("/requests/{request_id}/tasks/{task_id}", response_model=RequestDetailOut)
def update_task(request_id: int, task_id: int, body: TaskUpdateIn,
                db: Session = Depends(get_db), user: User = Depends(staff_user)):
    services.update_task(db, user, request_id, task_id, body.status, body.cancel_reason)
    return _load_detail(db, request_id, services.utcnow(), user)


@router.post("/requests/{request_id}/messages", response_model=RequestDetailOut)
def add_message(request_id: int, body: StaffMessageIn, db: Session = Depends(get_db), user: User = Depends(staff_user)):
    services.add_staff_message(db, user, request_id, body.kind, body.body)
    return _load_detail(db, request_id, services.utcnow(), user)


@router.post("/messages/{message_id}/triage", response_model=RequestDetailOut)
def triage(message_id: int, body: TriageIn, db: Session = Depends(get_db), user: User = Depends(staff_user)):
    target_id = services.triage(db, user, message_id, body.decision, body.subject, body.owner_id)
    return _load_detail(db, target_id, services.utcnow(), user)


@router.post("/requests/{request_id}/close", response_model=RequestDetailOut)
def close(request_id: int, body: CloseIn, db: Session = Depends(get_db), user: User = Depends(staff_user)):
    services.close(db, user, request_id, body.outcome, body.version)
    return _load_detail(db, request_id, services.utcnow(), user)
