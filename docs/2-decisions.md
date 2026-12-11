[← 1. Problem and scope](1-problem-and-scope.md) · **2. Decisions** · [3. Architecture →](3-architecture.md)

# 2. Decisions

Where a decision rests on something the brief doesn't say, it's marked *assumption*.

| Decision | Rejected | Why | Trade-off |
|---|---|---|---|
| Requests with tasks; can't close with open tasks; outcome required | Open/Complete status on an email | T3: replied isn't done | Staff must record tasks |
| Direct assignment + "Got it" | Acceptance queue | Work is never left without an owner | One extra click |
| Any staff can assign/reassign; reason needed to take a colleague's work; recorded | Only selected people assign | T2 stalls if they're away | Anyone can move work |
| One append-only history table, written in the same transaction | Assignment-only table; field-level diffs | Who did what, for every change | Every action must log (enforced in `services.py`) |
| Messages on closed/unowned requests go to triage; never auto-reopen | Auto-reopen | T1 thank-yous, T5 new questions | A person must sort them |
| Split into a new request, linked both ways | Reopen the old one; add a task to it | Keeps the old outcome true; new owner and due date | Two items instead of one |
| Split / dismiss only on closed requests; a brand-new request can be closed as "no action needed" | Allow on any request | On an open request the owner handles it | An owner can't split a new ask out of an open request |
| Tasks for colleagues appear in their "My work"; request keeps one owner | Teams | Priya: one accountable person, two teams | No push notification yet |
| Tasks need an owner first | Tasks on unowned requests | Work without an owner is what gets lost | One more step on new requests |
| Non-owners may reply, with a warning, recorded | Owner-only replies | Covering for a colleague, as the shared inbox allows today (*assumption*) | Two voices possible |
| Client sees a status line, not an email on assignment | Auto-notify on assignment | Reassignment noise; "fast reply" isn't "solved" | Client checks the portal |
| Notes excluded in the query **and** absent from client schemas | Hiding them in the frontend | Defence in depth | More schema code |
| Optimistic locking (version, 409) | Last write wins | Two people changing the same request | User reloads |
| Derived states computed, not stored | Stored status fields | Can't go stale | More complex query ([3](3-architecture.md)) |
| Same-origin via Vercel rewrite; host-only cookie | Frontend calling the API directly with CORS | Simpler and safer cookies | Vercel sees traffic in transit |
| AI labels only, human decides; local redaction first | AI auto-sorting; sending raw text | Regulated firm; accountability | Labels can be wrong (cautious "needs review") |
| Portal now, email designed but not built | Rushing email integration | The evidence is about ownership and unfinished work, not delivery | Clients must use the portal for now |

---
[← 1. Problem and scope](1-problem-and-scope.md) · [Overview](../README.md) · [3. Architecture →](3-architecture.md)
