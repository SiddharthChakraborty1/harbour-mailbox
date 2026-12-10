from typing import Literal

from fastapi import APIRouter, Depends
from sqlalchemy import and_, exists, func, or_, select
from sqlalchemy.orm import Session, joinedload

from app import services
from app.db import get_db
from app.deps import staff_user
from app.models import Event, Message, Request, RequestStatus, Role, Task, TaskStatus, User
from app.presenters import staff_overview, staff_summary, staff_summary_query
from app.schemas import (
    AssignIn, CloseIn, CountsOut, DueIn, PersonOut, RequestDetailOut, RequestSummaryOut, RequestOverviewOut,
    EventOut, MessageOut, TaskOut, StaffMessageIn, TaskIn, TaskUpdateIn, TriageIn, VersionIn,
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


def _load_detail(db: Session, request_id: int, now, viewer: User, compact: bool):
    db.expire_all()
    row = db.execute(staff_summary_query(viewer.id).where(Request.id == request_id)).one_or_none()
    if row is None:
        raise services.NotFound("Request not found")
    overview = staff_overview(db, row, now)
    if compact:
        return overview
    return RequestDetailOut(
        **overview.model_dump(),
        messages=_section_rows(db, request_id, Message, Message.author),
        tasks=_section_rows(db, request_id, Task, Task.assignee),
        events=_section_rows(db, request_id, Event, Event.actor),
    )


@router.get("/users", response_model=list[PersonOut])
def list_staff(db: Session = Depends(get_db), _: User = Depends(staff_user)):
    return db.scalars(select(User).where(User.role == Role.staff).order_by(User.name)).all()


@router.get("/requests", response_model=list[RequestSummaryOut])
def list_requests(view: View = "all", db: Session = Depends(get_db), user: User = Depends(staff_user)):
    query = staff_summary_query(user.id).where(_view_filter(view, user))
    if view == "closed":
        query = query.order_by(Request.created_at.desc()).limit(100)
    now = services.utcnow()
    summaries = [staff_summary(row, now) for row in db.execute(query)]
    if view != "closed":
        # Earliest promise first (overdue rises to the top); no due date last.
        summaries.sort(key=lambda s: (s.due_at is None, s.due_at or s.created_at, s.created_at))
    return summaries


@router.get("/requests/counts", response_model=CountsOut)
def counts(db: Session = Depends(get_db), user: User = Depends(staff_user)):
    def count(view: View) -> int:
        return db.scalar(select(func.count()).select_from(Request).where(_view_filter(view, user)))
    return CountsOut(triage=count("triage"), mine=count("mine"), all=count("all"))


def _section_rows(db, request_id, model, person):
    if db.get(Request, request_id) is None:
        raise services.NotFound("Request not found")
    return db.scalars(select(model).where(model.request_id == request_id)
                      .options(joinedload(person)).order_by(model.created_at, model.id)).all()


@router.get("/requests/{request_id}/messages", response_model=list[MessageOut])
def messages(request_id: int, db: Session = Depends(get_db), _: User = Depends(staff_user)):
    return _section_rows(db, request_id, Message, Message.author)


@router.get("/requests/{request_id}/tasks", response_model=list[TaskOut])
def tasks(request_id: int, db: Session = Depends(get_db), _: User = Depends(staff_user)):
    return _section_rows(db, request_id, Task, Task.assignee)


@router.get("/requests/{request_id}/history", response_model=list[EventOut])
def history(request_id: int, db: Session = Depends(get_db), _: User = Depends(staff_user)):
    return _section_rows(db, request_id, Event, Event.actor)


@router.get("/requests/{request_id}", response_model=RequestDetailOut | RequestOverviewOut)
def get_request(request_id: int, compact: bool = False, db: Session = Depends(get_db), user: User = Depends(staff_user)):
    return _load_detail(db, request_id, services.utcnow(), user, compact)


@router.post("/requests/{request_id}/assign", response_model=RequestDetailOut | RequestOverviewOut)
def assign(request_id: int, body: AssignIn, compact: bool = False, db: Session = Depends(get_db), user: User = Depends(staff_user)):
    services.assign(db, user, request_id, body.owner_id, body.reason, body.version)
    return _load_detail(db, request_id, services.utcnow(), user, compact)


@router.post("/requests/{request_id}/acknowledge", response_model=RequestDetailOut | RequestOverviewOut)
def acknowledge(request_id: int, body: VersionIn, compact: bool = False, db: Session = Depends(get_db), user: User = Depends(staff_user)):
    services.acknowledge(db, user, request_id, body.version)
    return _load_detail(db, request_id, services.utcnow(), user, compact)


@router.post("/requests/{request_id}/due", response_model=RequestDetailOut | RequestOverviewOut)
def set_due(request_id: int, body: DueIn, compact: bool = False, db: Session = Depends(get_db), user: User = Depends(staff_user)):
    services.set_due(db, user, request_id, body.due_at, body.version)
    return _load_detail(db, request_id, services.utcnow(), user, compact)


@router.post("/requests/{request_id}/tasks", response_model=RequestDetailOut | RequestOverviewOut)
def add_task(request_id: int, body: TaskIn, compact: bool = False, db: Session = Depends(get_db), user: User = Depends(staff_user)):
    services.add_task(db, user, request_id, body.description, body.waiting_on, body.assignee_id)
    return _load_detail(db, request_id, services.utcnow(), user, compact)


@router.patch("/requests/{request_id}/tasks/{task_id}", response_model=RequestDetailOut | RequestOverviewOut)
def update_task(request_id: int, task_id: int, body: TaskUpdateIn,
                compact: bool = False, db: Session = Depends(get_db), user: User = Depends(staff_user)):
    services.update_task(db, user, request_id, task_id, body.status, body.cancel_reason)
    return _load_detail(db, request_id, services.utcnow(), user, compact)


@router.post("/requests/{request_id}/messages", response_model=RequestDetailOut | RequestOverviewOut)
def add_message(request_id: int, body: StaffMessageIn, compact: bool = False, db: Session = Depends(get_db), user: User = Depends(staff_user)):
    services.add_staff_message(db, user, request_id, body.kind, body.body)
    return _load_detail(db, request_id, services.utcnow(), user, compact)


@router.post("/messages/{message_id}/triage", response_model=RequestDetailOut | RequestOverviewOut)
def triage(message_id: int, body: TriageIn, compact: bool = False, db: Session = Depends(get_db), user: User = Depends(staff_user)):
    target_id = services.triage(db, user, message_id, body.decision, body.subject, body.owner_id)
    return _load_detail(db, target_id, services.utcnow(), user, compact)


@router.post("/requests/{request_id}/close", response_model=RequestDetailOut | RequestOverviewOut)
def close(request_id: int, body: CloseIn, compact: bool = False, db: Session = Depends(get_db), user: User = Depends(staff_user)):
    services.close(db, user, request_id, body.outcome, body.version)
    return _load_detail(db, request_id, services.utcnow(), user, compact)
