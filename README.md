# Harbour Mailbox

A shared workspace for Harbour's eight staff that makes sure **no client request is forgotten**: every request has one accountable owner, a list of what is still outstanding, and closes with a written outcome.

**Live demo:** https://harbour.techside.in. Click any demo account on the login page (password `harbour-demo`).

| Staff | Clients |
|---|---|
| Priya (operations lead) · Leo (adviser) · Maya (service associate) · Tom (adviser) | Elena · Sam · Oliver (Elena's partner) · Noor |

The demo data is the brief's "Monday morning" sample (T1 to T6).

## The problem in one line

Harbour drops client requests because nothing records **who owns the work, what's still outstanding and who we're waiting on**; a read or answered email looks the same as finished work. As the brief puts it: *"Sometimes the conversation ends before the work does."*

## User story: Maya's Monday morning

> **As** a service associate sharing one inbox with seven colleagues, **I want** to see only what needs me and know when something is truly finished, **so that** no client waits because everyone assumed someone else had it.

1. **Maya logs in** and lands on **My work**, her requests and tasks colleagues gave her, most urgent first. She doesn't open every unread message to find out what needs her.
2. **New & unsorted** shows what nobody owns yet: Sam's application (**T2**), due tomorrow with no owner. She clicks **Take it myself**; from now on everyone can see it's hers.
3. She **replies to Sam** and adds a task, **"Signed form, client sends it"**. The request now reads **"Waiting on Sam"**, and it **can't be closed** until the form arrives (**T3**: answered is not done).
4. Elena's **"URGENT – thank you, I've found it now!"** (**T1**) arrived on a finished request. It didn't reopen anything; the AI classification suggests *no action needed*, and Maya confirms with one click.
5. Sam replied to last month's closed thread with a **new question** about his address (**T5**). Maya moves it to **a new request linked to the old one**, so the old outcome stays true and the background is one click away.
6. Oliver asks for "everything you have for Elena" (**T4**). Maya leaves a **private note** for Leo; Oliver can never see it, or any of Elena's requests.
7. When Sam's form arrives, Maya marks the task done and **closes the request with what was achieved**, not just "replied".

Every step above is recorded in the request's **history**: who did what, when and why.

## Wiki

| Page | What's in it |
|---|---|
| [1. Problem and scope](docs/1-problem-and-scope.md) | Evidence from the brief, what's solved / partly solved / not built, and the solution I rejected |
| [2. Decisions](docs/2-decisions.md) | Every product and engineering decision, the alternative rejected, why, and the trade-off |
| [3. Architecture and tech stack](docs/3-architecture.md) | Stack, where state lives, the main trade-off, concurrency, deployment |
| [4. Security and privacy](docs/4-security.md) | What's guaranteed and tested, and the known gaps |
| [5. AI classification](docs/5-ai-classification.md) | What it does, local redaction, safety, evaluation, footprint |
| [6. Future changes](docs/6-future-changes.md) | Joint access for partners, and email in/out, with concrete code and data changes |
| [7. Rollout and measures](docs/7-rollout-and-measures.md) | How Harbour starts using it around existing habits, and how we'd know it helps |
| [8. Testing, user feedback and AI use](docs/8-testing-and-ai-use.md) | Automated and browser tests, the user-test status, how AI was used and checked |
| [9. Known gaps and next priority](docs/9-gaps-and-next.md) | What's missing, and what I'd build next |
| [Running it locally](docs/running.md) | Setup, tests, deployment |

## Quick start

```bash
# backend/  (Python 3.12)
pip install -r requirements.txt && cp .env.example .env   # set DATABASE_URL, TEST_DATABASE_URL, JWT_SECRET
alembic upgrade head && python -m app.seed --reset && uvicorn app.main:app --reload
# frontend/ (Node)
npm install && npm run dev                                  # http://localhost:5173
```
Full instructions: [Running it locally](docs/running.md).
