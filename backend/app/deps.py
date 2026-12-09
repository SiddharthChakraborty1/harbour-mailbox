from fastapi import Depends, HTTPException, Request
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import Role, User
from app.security import read_token

SESSION_COOKIE = "harbour_session"


def current_user(request: Request, db: Session = Depends(get_db)) -> User:
    # The role is read from the database on every request, not from the
    # token, so changing someone's role takes effect immediately.
    token = request.cookies.get(SESSION_COOKIE)
    user_id = read_token(token) if token else None
    user = db.get(User, user_id) if user_id else None
    if user is None:
        raise HTTPException(status_code=401, detail="Please log in")
    return user


def staff_user(user: User = Depends(current_user)) -> User:
    if user.role != Role.staff:
        raise HTTPException(status_code=403, detail="Staff only")
    return user


def client_user(user: User = Depends(current_user)) -> User:
    if user.role != Role.client:
        raise HTTPException(status_code=403, detail="Clients only")
    return user
