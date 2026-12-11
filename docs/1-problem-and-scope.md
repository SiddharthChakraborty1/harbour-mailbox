[← Overview](../README.md) · **1. Problem and scope** · [2. Decisions →](2-decisions.md)

# 1. Problem and scope

## Evidence
Every quote and Monday thread shows the state of a **conversation** standing in for the state of the **work**:

| Evidence | Failure |
|---|---|
| Leo: *"Someone read this yesterday, but nobody replied. I assumed they were handling it."* | Read is not owned |
| Maya: *"I answered the question, but we still need the signed form. Is this done or not?"* (T3, Elena's signed form) | Replied is not done |
| Elena: *"I replied to last month's email because it had the background. This is a new question."* (also T5: Sam's new address on an old thread) | Same thread is not the same request |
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
| Maya: done or not? (T3, Elena's signed form) | Solved: tasks block closing; outcome required |
| Priya: one accountable person, two teams | Solved: one owner + tasks for colleagues |
| Elena: new question in an old thread (also T5: Sam's new address) | Solved: triage, linked new request |
| Leo: note must never reach the client | Solved: enforced in the API, tested |
| T2: Sam's application, no owner, deadline tomorrow | Solved: New & unsorted, due date, overdue flag |
| Maya: opening every unread email (T1, Elena's "thank you, found it") | Mostly: My work, next-step banner, No action needed, AI classification |
| Priya: fast is not solved | Partly: every close records an outcome; no reporting view yet |
| Elena: partner sees joint paperwork only (T4, Oliver asking for Elena's documents) | Partly: clients fully isolated; shared access designed ([6](6-future-changes.md)) |
| T6: Noor's reply, draft saved, delivery unknown | Not handled: needs real email, designed ([6](6-future-changes.md)) |

**Deferred, and why**
- **Email in and out:** most of the evidence is about ownership and knowing when work is done, not about delivery; only T6 (Noor's reply, delivery unknown) is a delivery problem. The design is ready ([6B](6-future-changes.md)).
- **Joint access (T4, Oliver asking for Elena's documents):** it needs a decision Harbour hasn't recorded (what is joint, and who consented), so building it now would mean guessing. Designed in [6A](6-future-changes.md).
- **Reporting dashboard:** outcomes need recording first; the measures come from them ([7](7-rollout-and-measures.md)).
- **Attachments, notifications outside the app, teams:** not needed to take a request from arrival to outcome.
- **Account management:** no sign-up, invite, password reset or admin screen; all staff and client accounts come from the seed script. Not part of the evidence.

## Monday morning: missing information and assumptions
| Thread | What the product helps staff notice and do | Missing from today's records | Assumption |
|---|---|---|---|
| T1 Elena, "URGENT, thank you" | Lands in New & unsorted labelled *No action needed*; one click dismisses it | What was found; whether anything else is outstanding | "URGENT" refers to the earlier search, not a new problem |
| T2 Sam, appointment Tuesday | No owner, so it shows in New & unsorted; a due date before Tuesday; overdue flag; tasks list what's missing | What is outstanding on the application; who promised the confirmation | The promise came from Harbour in Thursday's reply |
| T3 Elena, signed form | A task "signed form, waiting on client" keeps it open; it can't be closed as complete | Nothing records that the form is still needed | The work isn't done until the form arrives |
| T4 Oliver, joint paperwork | Oliver sees only his own requests; Leo can't share by mistake; a private note asks a colleague | What Elena consented to share; which documents are joint | Nothing of Elena's goes to Oliver without her recorded consent |
| T5 Sam, new address | Goes to New & unsorted instead of reopening the old request; split into a linked new request with its own owner | Whether Leo should own the new work | A change of address is new work, not part of the finished application |
| T6 Noor, appointment move | Not solved yet: replies happen in the app; delivery status needs real email ([6B](6-future-changes.md)) | Whether the reply was sent or delivered; whether the appointment moved | Noor hasn't had an answer |

## Rejected: telling the client when an owner is assigned
Reassuring on the surface, but every internal reassignment (Maya on leave → Leo) would email the client, and it's the "fast reply" signal Priya says doesn't mean solved. Instead, the portal shows a status line: who has it and when to expect a reply.

---
[← Overview](../README.md) · [2. Decisions →](2-decisions.md)
