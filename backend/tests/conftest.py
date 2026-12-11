import os
from pathlib import Path

from dotenv import dotenv_values

# Point the app at the TEST database before anything imports app.config.
_env = dotenv_values(Path(__file__).resolve().parents[1] / ".env")
_test_url = os.environ.get("TEST_DATABASE_URL") or _env.get("TEST_DATABASE_URL")
_dev_url = os.environ.get("DATABASE_URL") or _env.get("DATABASE_URL")
if not _test_url:
    raise RuntimeError("Set TEST_DATABASE_URL: the tests wipe the database they run against.")
if _test_url == _dev_url:
    raise RuntimeError("TEST_DATABASE_URL must be a different database from DATABASE_URL.")
os.environ["DATABASE_URL"] = _test_url

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import text  # noqa: E402

from app.db import Base, SessionLocal, engine  # noqa: E402
from app.config import settings  # noqa: E402
from app.main import app  # noqa: E402
from app.models import Role, StaffRole, User  # noqa: E402
from app.security import hash_password  # noqa: E402

PASSWORD = "test-pass"


@pytest.fixture(scope="session", autouse=True)
def schema():
    # Start from an empty schema, so tables renamed or removed by later
    # migrations (e.g. opening_assessments) can't block the rebuild.
    with engine.begin() as conn:
        conn.execute(text("DROP SCHEMA public CASCADE"))
        conn.execute(text("CREATE SCHEMA public"))
    Base.metadata.create_all(engine)
    yield


@pytest.fixture(autouse=True)
def users(monkeypatch):
    # Model evaluations are opt-in; ordinary API tests never use a developer key.
    monkeypatch.setattr(settings, "openai_api_key", None)
    with engine.begin() as conn:
        conn.execute(text("TRUNCATE events, tasks, messages, requests, users RESTART IDENTITY CASCADE"))
    pw = hash_password(PASSWORD)
    people = {
        "maya": User(name="Maya", email="maya@t.test", password_hash=pw, role=Role.staff, staff_role=StaffRole.associate),
        "leo": User(name="Leo", email="leo@t.test", password_hash=pw, role=Role.staff, staff_role=StaffRole.adviser),
        "elena": User(name="Elena", email="elena@t.test", password_hash=pw, role=Role.client),
        "sam": User(name="Sam", email="sam@t.test", password_hash=pw, role=Role.client),
    }
    with SessionLocal() as db:
        db.add_all(people.values())
        db.commit()
        return {k: v.id for k, v in people.items()}


@pytest.fixture
def login():
    """login("maya") -> a TestClient carrying Maya's session cookie."""
    def _login(name: str) -> TestClient:
        c = TestClient(app)
        r = c.post("/api/auth/login", json={"email": f"{name}@t.test", "password": PASSWORD})
        assert r.status_code == 200, r.text
        return c
    return _login
