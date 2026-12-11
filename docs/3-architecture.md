[← 2. Decisions](2-decisions.md) · **3. Architecture and tech stack** · [4. Security →](4-security.md)

# 3. Architecture and tech stack

```
Browser ──> Vercel (React + TypeScript)
              └─ /api/*  rewritten to ──> Render (FastAPI, Python 3.12) ──> Neon Postgres
                                            └─ background worker (AI classification, optional)
```

## Tech stack

| Layer | Choice | Why |
|---|---|---|
| Backend | FastAPI, SQLAlchemy 2 (sync), Pydantic | Typed request/response schemas; sync is plenty for 8 users and simpler to debug |
| Database | Postgres (Neon), Alembic migrations | Relational data, transactions, row locks; branches for dev/test/prod |
| Frontend | React + TypeScript + Vite, plain CSS | Small, fast to build; no UI framework to fight |
| Hosting | Render (API, Starter 0.5 CPU / 512 MB), Vercel (frontend) | Always-on API; frontend on a CDN |
| AI (optional) | OpenAI Responses API; Presidio + spaCy locally | Structured output; redaction before anything leaves |

## Code layout

- `backend/app/services.py`: **every change goes through here**: validate → change rows → write history → commit once.
- `backend/app/presenters.py`: builds responses; the inbox is **one SQL query** that also computes the derived states.
- `backend/app/routers/`: `auth`, `staff`, `client`. Staff and client have **separate response schemas**; the client ones have no fields for notes, tasks or history.
- `backend/app/opening_labels.py`, `redaction.py`: AI classification and local redaction ([5](5-ai-classification.md)).
- `frontend/src/staff`, `frontend/src/client`: inbox list, reading pane, request details; responsive.

## Where important state lives

Everything lives in **Postgres**, the single source of truth. The browser holds only the session cookie and what's on screen.

| Table | Holds |
|---|---|
| `requests` | client, owner, `acknowledged_at`, `due_at`, status, outcome, `parent_request_id` (split link), `version` |
| `messages` | client messages, replies and private notes (`kind`), `needs_triage` |
| `tasks` | what's outstanding, `waiting_on` (Harbour / client), optional assignee |
| `events` | append-only history of every change, with JSON details |
| `message_assessments` | AI classification jobs and results, one per message |

**Derived, never stored:** needs triage, overdue, not confirmed, waiting on client, client waiting for a reply, "my tasks". Computed in the inbox query from the facts above, so they can't go stale the way Harbour's spreadsheet does.

## The main trade-off

**Derived states are computed on every read instead of stored.** They're always consistent with the facts, with no background job to keep them in sync. The cost is a more complex list query, computed per request. At Harbour's size (8 staff, 500 clients) that's trivial; at much larger scale I'd keep the same rules but materialise them (indexed columns updated in the same transaction) and paginate the list.

## Concurrency

Each request has a `version`. Changes send the version the user's screen showed; a stale one gets **409 "Someone else changed this request. Reload"** instead of silently overwriting. Truly simultaneous writes are caught by SQLAlchemy's version counter, and triage takes row locks. Tested: two simultaneous closes produce one close and one history entry.

## Same-origin by design

Vercel forwards `/api` to Render, so the browser talks to one site: no CORS, and a first-party session cookie (`httpOnly`, `Secure`, `SameSite=Lax`). Adding the custom domain needed no code change.

## Deployment

Pushing to `main` deploys both. Render runs `alembic upgrade head` **before** switching to the new version; if a migration fails, the old version keeps serving.

---
[← 2. Decisions](2-decisions.md) · [Overview](../README.md) · [4. Security →](4-security.md)
