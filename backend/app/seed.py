"""Demo data: Harbour's "Monday morning" sample, with times relative to now.

    python -m app.seed           # seed an empty database
    python -m app.seed --reset   # wipe everything and seed again
"""
import argparse
from datetime import datetime, timedelta, timezone

from sqlalchemy import select, text

from app.db import SessionLocal
from app.models import (
    Event, Message, MessageAssessment, MessageKind, Request, RequestStatus, Role, StaffRole, Task, User, WaitingOn,
)
from app.security import hash_password

DEMO_PASSWORD = "harbour-demo"

STAFF = [
    ("Priya Shah", "priya@harbour.test", None),            # operations lead
    ("Leo Grant", "leo@harbour.test", StaffRole.adviser),
    ("Maya Patel", "maya@harbour.test", StaffRole.associate),
    ("Tom Reid", "tom@harbour.test", StaffRole.adviser),
]
CLIENTS = [
    ("Elena Rossi", "elena@client.test"),
    ("Sam Okafor", "sam@client.test"),
    ("Oliver Hart", "oliver@client.test"),                 # Elena's partner
    ("Noor Haddad", "noor@client.test"),
]


def seed(db) -> None:
    now = datetime.now(timezone.utc)

    def ago(**kw) -> datetime:
        return now - timedelta(**kw)

    password_hash = hash_password(DEMO_PASSWORD)  # bcrypt is slow on purpose; hash once
    u: dict[str, User] = {}
    for name, email, staff_role in STAFF:
        u[name.split()[0].lower()] = User(name=name, email=email, password_hash=password_hash,
                                          role=Role.staff, staff_role=staff_role)
    for name, email in CLIENTS:
        u[name.split()[0].lower()] = User(name=name, email=email, password_hash=password_hash,
                                          role=Role.client)
    db.add_all(u.values())
    db.flush()

    def event(req, actor, type_, at, **data):
        db.add(Event(request=req, actor_id=actor.id, type=type_, data=data, created_at=at))

    def request(client, subject, at, owner=None, acked=False, due=None):
        req = Request(client_id=client.id, subject=subject, created_at=at, due_at=due,
                      owner_id=owner.id if owner else None,
                      acknowledged_at=at + timedelta(minutes=20) if acked else None)
        db.add(req)
        event(req, client, "created", at)
        if owner:
            event(req, u["priya"], "assigned", at + timedelta(minutes=10),
                  from_name=None, to_name=owner.name, reason=None)
            if acked:
                event(req, owner, "acknowledged", at + timedelta(minutes=20))
        return req

    def message(req, author, kind, body, at, needs_triage=False):
        msg = Message(request=req, author_id=author.id, kind=kind, body=body,
                      created_at=at, needs_triage=needs_triage)
        db.add(msg)
        type_ = {MessageKind.client: "client_message", MessageKind.reply: "replied",
                 MessageKind.note: "note_added"}[kind]
        event(req, author, type_, at)
        return msg

    def close(req, actor, outcome, at):
        req.status, req.outcome = RequestStatus.closed, outcome
        event(req, actor, "closed", at, outcome=outcome)

    C, R, N = MessageKind.client, MessageKind.reply, MessageKind.note

    # T1: Elena's thank-you lands on an already-finished request.
    t1 = request(u["elena"], "Documents for annual review", ago(days=6), u["maya"], acked=True)
    message(t1, u["elena"], C, "Could you remind me which documents you need for my annual review?", ago(days=6))
    message(t1, u["maya"], R, "Of course: last year's P60, your latest pension statement and photo ID.", ago(days=5, hours=22))
    close(t1, u["maya"], "Sent Elena the list of documents for her review", ago(days=5, hours=21))
    t1_thanks = message(t1, u["elena"], C, "URGENT - thank you, I've found it now!", ago(minutes=50), needs_triage=True)

    # T2: a promise with a deadline and nobody accountable.
    t2 = request(u["sam"], "Application: confirmation before appointment", ago(days=5), due=now + timedelta(days=1))
    message(t2, u["sam"], C, "I've sent in my application form.", ago(days=5))
    message(t2, u["tom"], R, "Thanks Sam. Someone will confirm everything before your appointment on Tuesday.", ago(days=4))
    message(t2, u["sam"], C, "You said someone would confirm before my appointment on Tuesday. Is anything missing?",
            ago(days=3, hours=1), needs_triage=True)

    # T3: answered, but not finished.
    t3 = request(u["elena"], "Signed form for pension transfer", ago(days=2), u["maya"], acked=True,
                 due=now + timedelta(days=3))
    message(t3, u["elena"], C, "I have a few questions about the transfer form before I sign it.", ago(days=2))
    message(t3, u["maya"], R, "I've answered your questions below. We still need your signed form.", ago(hours=1, minutes=10))
    db.add(Task(request=t3, description="Signed transfer form from Elena", waiting_on=WaitingOn.client,
                created_at=ago(hours=1, minutes=9)))
    event(t3, u["maya"], "task_added", ago(hours=1, minutes=9), task="Signed transfer form from Elena",
          waiting_on="client", assignee_name=None)

    # T4: a partner asking for someone else's documents.
    t4 = request(u["oliver"], "Request for Elena's documents", ago(hours=1), u["leo"], due=now + timedelta(days=1))
    message(t4, u["oliver"], C, "Elena said you have the documents. Please send me everything you have for her.", ago(hours=1))
    message(t4, u["maya"], N, "Oliver is Elena's partner. We only have access agreed for their joint paperwork. "
                              "Check with Elena before sending anything else.", ago(minutes=40))

    # T5: a new question inside an old, finished thread.
    t5 = request(u["sam"], "Pension transfer application", ago(days=35), u["leo"], acked=True)
    message(t5, u["sam"], C, "Here's my signed application.", ago(days=35))
    message(t5, u["leo"], R, "Thanks Sam, it's been submitted to the provider.", ago(days=34))
    close(t5, u["leo"], "Application submitted and confirmed with the provider", ago(days=34))
    t5_address = message(t5, u["sam"], C, "Also, I've moved. Where should I send my new address?", ago(minutes=55), needs_triage=True)

    # Queue AI classification for the messages that arrived on closed requests
    # (T1, T5). The API's worker processes them if it has an OpenAI key; without
    # one, nothing is sent and no label is shown.
    db.flush()
    for msg in (t1_thanks, t5_address):
        db.add(MessageAssessment(request_id=msg.request_id, message_id=msg.id))

    # T6: an appointment change nobody has answered; the promise has passed.
    t6 = request(u["noor"], "Moving our appointment", ago(days=3), u["maya"], acked=True, due=ago(hours=3))
    message(t6, u["noor"], C, "Can we move our appointment to Wednesday?", ago(days=3))

    db.commit()


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--reset", action="store_true", help="delete all data first")
    args = parser.parse_args()
    with SessionLocal() as db:
        if args.reset:
            db.execute(text("TRUNCATE events, tasks, messages, requests, users RESTART IDENTITY CASCADE"))
            db.commit()
        elif db.scalar(select(User.id).limit(1)) is not None:
            print("Database already has data. Use --reset to start over.")
            return
        seed(db)
    print(f"Seeded. Every demo account uses the password: {DEMO_PASSWORD}")


if __name__ == "__main__":
    main()
