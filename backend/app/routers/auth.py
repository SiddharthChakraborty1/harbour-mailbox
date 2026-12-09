from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import settings
from app.db import get_db
from app.deps import SESSION_COOKIE, current_user
from app.models import User
from app.schemas import LoginIn, UserOut
from app.security import create_token, verify_password

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/login", response_model=UserOut)
def login(body: LoginIn, response: Response, db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(User.email == body.email.strip().lower()))
    if user is None or not verify_password(body.password, user.password_hash):
        # Same message either way, so the form doesn't reveal which emails exist.
        raise HTTPException(status_code=401, detail="Email or password is incorrect")
    response.set_cookie(
        SESSION_COOKIE, create_token(user.id),
        httponly=True,            # JavaScript can't read it, so XSS can't steal it
        samesite="lax",           # not sent on cross-site POSTs (basic CSRF protection)
        secure=settings.cookie_secure,
        max_age=settings.jwt_expire_minutes * 60,
        path="/",
    )
    return user


@router.post("/logout", status_code=204)
def logout(response: Response):
    response.delete_cookie(SESSION_COOKIE, path="/")


@router.get("/me", response_model=UserOut)
def me(user: User = Depends(current_user)):
    return user
