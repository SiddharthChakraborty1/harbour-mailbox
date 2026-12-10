from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app import services
from app.db import get_db
from app.deps import client_user
from app.models import Request, User
from app.presenters import client_detail, client_summary, client_summary_query
from app.schemas import ClientMessageIn, ClientRequestDetailOut, ClientRequestIn, ClientRequestOut

router = APIRouter(prefix="/client", tags=["client"])


@router.get("/requests", response_model=list[ClientRequestOut])
def my_requests(db: Session = Depends(get_db), user: User = Depends(client_user)):
    rows = db.execute(
        client_summary_query().where(Request.client_id == user.id)
        .order_by(Request.created_at.desc())
    ).all()
    return sorted((client_summary(req, last_activity) for req, last_activity in rows), key=lambda s: s.last_activity_at, reverse=True)


@router.get("/requests/{request_id}", response_model=ClientRequestDetailOut)
def my_request(request_id: int, db: Session = Depends(get_db), user: User = Depends(client_user)):
    return client_detail(db, services.get_client_request(db, user, request_id))


@router.post("/requests", response_model=ClientRequestDetailOut, status_code=201)
def new_request(body: ClientRequestIn, db: Session = Depends(get_db), user: User = Depends(client_user)):
    request_id = services.client_create_request(db, user, body.subject, body.body)
    return client_detail(db, services.get_client_request(db, user, request_id))


@router.post("/requests/{request_id}/messages", response_model=ClientRequestDetailOut)
def reply(request_id: int, body: ClientMessageIn, db: Session = Depends(get_db), user: User = Depends(client_user)):
    services.client_add_message(db, user, request_id, body.body)
    db.expire_all()
    return client_detail(db, services.get_client_request(db, user, request_id))
