[← 1. Problem and scope](1-problem-and-scope.md) · **2. Decisions** · [3. Architecture →](3-architecture.md)

# 2. Decisions

*Assumption* marks a decision resting on something the brief doesn't say.

| Decision | Rejected | Why | Trade-off |
|---|---|---|---|
| Tasks; no closing with open tasks; outcome required | Open/Complete on an email | T3 (Elena's signed form): replied isn't done | Staff record tasks |
| Direct assignment + "Got it" | Acceptance queue | Never without an owner | One extra click |
| Any staff can (re)assign; reason to take a colleague's work; recorded | Only selected people | T2 (Sam's unowned application) stalls if they're away | Anyone can move work |
| Append-only history, same transaction | Assignment-only log; field diffs | Who did what, always | Every action must log (`services.py`) |
| Closed/unowned-request messages go to triage; no auto-reopen | Auto-reopen | T1 (Elena's thank-you), T5 (Sam's new question) | A person sorts them |
| Split into a linked new request | Reopen old; add a task to it | Old outcome stays true; own owner and due date | Two items, not one |
| Split/dismiss only on closed requests; a brand-new request can close as "no action needed" | Allow on any request | On an open request the owner handles it | No splitting out of an open request |
| Colleague tasks appear in their My work; one owner | Teams | Priya: one accountable person | No push notification yet |
| Tasks need an owner | Tasks on unowned requests | Ownerless work gets lost | One more step |
| Non-owners may reply, warned and recorded | Owner-only replies | Covering for colleagues, as today (*assumption*) | Two voices possible |
| Portal status line | Email on assignment | Reassignment noise; fast is not solved | Client checks the portal |
| Notes excluded in the query and absent from client schemas | Hide in the frontend | Defence in depth | More schema code |
| Optimistic locking (version, 409) | Last write wins | Concurrent edits | User reloads |
| Derived states computed, not stored | Stored status fields | Can't go stale | Heavier query ([3](3-architecture.md)) |
| Same origin via Vercel rewrite; host-only cookie | Direct API calls with CORS | Simpler, safer cookies | Vercel sees traffic in transit |
| AI labels only; local redaction first | AI auto-sorting; raw text sent | Regulated firm, accountability | Labels can be wrong (cautious) |
| Portal now, email designed | Rushed email integration | Evidence is about ownership, not delivery | Clients use the portal for now |

---
[← 1. Problem and scope](1-problem-and-scope.md) · [Overview](../README.md) · [3. Architecture →](3-architecture.md)
