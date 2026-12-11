[← Overview](../README.md) · **1. Problem and scope** · [2. Decisions →](2-decisions.md)

# 1. Problem and scope

## Evidence
Every quote and Monday thread shows the state of a **conversation** standing in for the state of the **work**:

| Evidence | Failure |
|---|---|
| Leo: *"Someone read this yesterday, but nobody replied. I assumed they were handling it."* | Read is not owned |
| Maya: *"I answered the question, but we still need the signed form. Is this done or not?"* (T3) | Replied is not done |
| Elena: *"I replied to last month's email because it had the background. This is a new question."* (T5) | Same thread is not the same request |
| Priya: *"A fast reply looks good on the dashboard. It doesn't tell me whether we solved the problem."* | Fast is not solved |
| T2: Sam, no owner, appointment tomorrow | Nobody accountable for a promise |

**Whose problem first:** the staff doing the work (Maya, Leo). Priya's reporting and the client's experience depend on the work being tracked correctly first.

## What the product does
- **The request is the unit of work**, not the email thread: one client, one owner, a due date (the promise), tasks, an outcome.
- **Ownership:** any staff member can assign or reassign (a reason is required to take a colleague's work). The owner confirms with **Got it**; "not confirmed" is visible to all.
- **Tasks** say what's still needed and who it waits on (Harbour or the client). A task given to a colleague appears in their **My work**. A request **can't close with an open task**, and closing needs a written outcome.
- **Triage:** a message on a closed or unowned request goes to **New & unsorted** and never reopens anything by itself. Staff choose: no action, reopen, or a **new request linked to the old one**.
- **Private notes** sit in the thread and are never returned by the client API.
- **History** of every change, saved in the same transaction as the change.
- **Next step banner:** what needs doing, in plain words.
- **AI classification** (optional) labels messages that need sorting; it never acts ([5](5-ai-classification.md)).
- **Client portal:** own requests only, a status line ("With Leo Grant, we aim to get back to you by…"), the conversation without notes, tasks or history.

## Coverage of the brief
| Item | Status |
|---|---|
| Leo: nobody replied | Solved: single owner, Got it, unconfirmed work visible |
| Maya: done or not? (T3) | Solved: tasks block closing; outcome required |
| Priya: one accountable person, two teams | Solved: one owner + tasks for colleagues |
| Elena: new question in an old thread (T5) | Solved: triage, linked new request |
| Leo: note must never reach the client | Solved: enforced in the API, tested |
| T2: no owner, deadline tomorrow | Solved: New & unsorted, due date, overdue flag |
| Maya: opening every unread email (T1) | Mostly: My work, next-step banner, No action needed, AI classification |
| Priya: fast is not solved | Partly: every close records an outcome; no reporting view yet |
| Elena: partner sees joint paperwork only (T4) | Partly: clients fully isolated; shared access designed ([6](6-future-changes.md)) |
| T6: draft saved, delivery unknown | Not handled: needs real email, designed ([6](6-future-changes.md)) |

**Not built on purpose:** email in/out and joint access (both designed in [6](6-future-changes.md)), attachments, a reporting dashboard, notifications outside the app, teams, and account management: there's no sign-up, invite, password reset or admin screen, so all staff and client accounts come from the seed script.

## Rejected: telling the client when an owner is assigned
Reassuring on the surface, but every internal reassignment (Maya on leave → Leo) would email the client, and it's the "fast reply" signal Priya says doesn't mean solved. Instead, the portal shows a status line: who has it and when to expect a reply.

---
[← Overview](../README.md) · [2. Decisions →](2-decisions.md)
