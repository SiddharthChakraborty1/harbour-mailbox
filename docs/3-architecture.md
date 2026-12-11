[← 2. Decisions](2-decisions.md) · **3. Architecture and tech stack** · [4. Security →](4-security.md)

# 3. Architecture and tech stack

```
Browser → Vercel (React + TypeScript)
            └ /api/* rewritten to → Render (FastAPI, Python 3.12) → Neon Postgres
                                      └ background worker (AI classification, optional)
```

| Layer | Choice | Why |
|---|---|---|
| Backend | FastAPI, SQLAlchemy 2 (sync), Pydantic | Typed schemas; sync is ample for 8 users and simpler to debug |
| Database | Postgres (Neon), Alembic | Relations, transactions, row locks; dev/test/prod branches |
| Frontend | React + TypeScript + Vite, plain CSS | Small and fast to build |
| Hosting | Render (API, 0.5 CPU / 512 MB), Vercel | Always-on API; frontend on a CDN |
| AI (optional) | OpenAI Responses API; Presidio + spaCy locally | Structured output; redaction before anything leaves |

**Code:** `services.py` handles every change (validate → change rows → write history → one commit). `presenters.py` builds responses; the inbox is one SQL query that also computes derived states. `routers/` has `auth`, `staff`, `client`, with separate staff and client response schemas (the client ones have no fields for notes, tasks or history). `opening_labels.py` and `redaction.py` hold the AI part. `frontend/src/staff` and `frontend/src/client` hold the UI.

## Where state lives
All in **Postgres**; the browser holds only the session cookie and what's on screen.

| Table | Holds |
|---|---|
| `requests` | client, owner, `acknowledged_at`, `due_at`, status, outcome, `parent_request_id` (split link), `version` |
| `messages` | client messages, replies, private notes (`kind`); `needs_triage` |
| `tasks` | what's outstanding; `waiting_on` (Harbour/client); optional assignee |
| `events` | append-only history, with JSON details |
| `message_assessments` | AI classification jobs and results, one per message |

**Derived, never stored:** needs triage, overdue, not confirmed, waiting on client, client awaiting a reply, my tasks. Computed in the inbox query, so they can't go stale like the spreadsheet.

## Main trade-off
Computing derived states on every read keeps them always consistent with no sync job, at the cost of a heavier list query. Trivial at 8 staff and 500 clients; at large scale, the same rules would be stored in indexed columns updated in the same transaction, with a paginated list.

## Concurrency
Each change carries the `version` the user saw; a stale one gets **409 "Someone else changed this request. Reload"** instead of overwriting. SQLAlchemy's version counter catches truly simultaneous writes, and triage takes row locks. Tested: two simultaneous closes give one close and one history entry.

## Same origin and deployment
Vercel forwards `/api` to Render, so the browser sees one site: no CORS, first-party cookie (`httpOnly`, `Secure`, `SameSite=Lax`); the custom domain needed no code. Pushing to `main` deploys both; Render runs `alembic upgrade head` before switching, and keeps the old version if a migration fails.

---
[← 2. Decisions](2-decisions.md) · [Overview](../README.md) · [4. Security →](4-security.md)
