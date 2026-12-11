[← 6. Future changes](6-future-changes.md) · **7. Rollout and measures** · [8. Testing and AI use →](8-testing-and-ai-use.md)

# 7. Rolling it out at Harbour, and how we'd know it helps

## Existing habits it has to fit
Everyone opens the shared inbox; outstanding work lives in a spreadsheet; work passes between advisers and service associates.

## Rollout
1. **Week 0, import:** each open spreadsheet row becomes a request with its owner, due date and outstanding items as tasks. Nothing starts from zero.
2. **Weeks 1–2, pilot:** two staff (one adviser, one service associate) run their requests in the app; the spreadsheet stays read-only as a fallback. Until email is connected, staff log incoming client emails as requests (a stated limitation of this version).
3. **Daily habit:** a 10-minute morning look at **New & unsorted** and **All open** (sorted by due date) replaces "open every unread email".
4. **Week 3:** everyone moves over and the spreadsheet is retired. Once email is connected ([6B](6-future-changes.md)), clients notice no change at all.

## How we'd measure it
All from the `events` table; no extra tracking needed.

| Measure | Why it matters |
|---|---|
| Time from arrival to an owner | Leo's "I assumed they were handling it" |
| Time from assignment to "Got it" | Accountability actually taken |
| Requests past their due date | Promises kept (T2) |
| Closed requests with a real outcome | Priya's "solved, not just replied" |
| **Follow-ups or reopens within 14 days of closing** | The honest check that "closed" meant solved |
| Age of the oldest unsorted message | Nothing sitting unseen |
| How often staff overrule the AI label | Whether the AI is helping |

---
[← 6. Future changes](6-future-changes.md) · [Overview](../README.md) · [8. Testing and AI use →](8-testing-and-ai-use.md)
