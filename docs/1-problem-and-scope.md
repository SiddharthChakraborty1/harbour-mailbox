[← Overview](../README.md) · **1. Problem and scope** · [2. Decisions →](2-decisions.md)

# 1. Problem and scope

## The evidence

Every interview quote and Monday thread shows the same failure: the state of a **conversation** standing in for the state of the **work**.

| Evidence from the brief | What goes wrong |
|---|---|
| Leo: *"Someone read this yesterday, but nobody replied. I assumed they were handling it."* | Read is not the same as owned |
| Maya: *"I answered the question, but we still need the signed form. Is this done or not?"* (T3) | Replied is not the same as done |
| Elena: *"I replied to last month's email because it had the background. This is a new question."* (T5) | Same thread is not the same request |
| Priya: *"A fast reply looks good on the dashboard. It doesn't tell me whether we solved the problem."* | Fast is not the same as solved |
| T2: Sam, no owner, appointment tomorrow | Nobody accountable for a promise |

**Whose problem first:** the staff who do the work (Maya and Leo). Priya's reporting and the client's experience both depend on the work being tracked correctly first.

## What the product does

- **The request, not the email thread, is the unit of work:** one client, one owner, a due date (the promise), tasks, and an outcome.
- **Ownership:** any staff member can assign or reassign (a reason is required to take a colleague's work). The owner confirms with **Got it**; "not confirmed" is visible to everyone.
- **Tasks** record what's still needed and who it's waiting on. A task given to a colleague appears in **their** "My work". **A request can't close while a task is open**, and closing needs a written outcome.
- **Triage:** a message on a closed or unowned request goes to **New & unsorted** and never reopens anything by itself. Staff choose: no action, reopen, or **a new request linked to the old one**.
- **Private notes** sit in the thread and are **never returned by the client API**.
- **History** of every change, written in the same transaction as the change.
- **A "Next step" banner** says in plain words what needs doing.
- **AI classification** (optional) labels messages that need sorting. It never acts by itself. See [5. AI classification](5-ai-classification.md).
- **Client portal:** own requests only, a status line ("With Leo Grant, we aim to get back to you by…"), and the conversation without notes, tasks or history.

## Coverage of the brief

| Item | Status |
|---|---|
| Leo: nobody replied | **Solved:** single owner, Got it, unconfirmed work visible |
| Maya: is this done or not? (T3) | **Solved:** tasks block closing; outcome required |
| Priya: one person accountable, two teams | **Solved:** one owner + tasks for colleagues |
| Elena: new question in an old thread (T5) | **Solved:** triage, split into a linked request |
| Leo: note must never reach the client | **Solved:** enforced in the API, tested |
| Maya: opening every unread email (T1) | **Mostly:** My work, next-step banner, No action needed, AI classification |
| T2: no owner, deadline tomorrow | **Solved:** New & unsorted, due date, overdue flag |
| Priya: fast reply is not solved | **Partly:** every close records an outcome; no reporting view yet |
| Elena: partner sees joint paperwork only (T4) | **Partly:** clients fully isolated; shared access designed in [6](6-future-changes.md), not built |
| T6: draft saved, delivery unknown | **Not handled:** needs real email; designed in [6](6-future-changes.md) |

## Deliberately not built
Real email in/out, joint access (both designed in [6](6-future-changes.md)), attachments, a reporting dashboard, notifications outside the app, teams.

## A plausible solution I rejected
**Telling the client automatically when an owner is assigned.** It looks reassuring, but every internal reassignment (Maya on leave → Leo) would email the client, and it's exactly the "fast reply" signal Priya says doesn't mean the problem is solved. Instead, the client portal shows a status line: who has it, and when to expect a reply.

---
[← Overview](../README.md) · [2. Decisions →](2-decisions.md)
