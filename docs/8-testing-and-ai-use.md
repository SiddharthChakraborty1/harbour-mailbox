[← 7. Rollout and measures](7-rollout-and-measures.md) · **8. Testing, user feedback and AI use** · [9. Gaps and next →](9-gaps-and-next.md)

# 8. Testing, user feedback and AI use

## Automated tests (`backend/tests`)
21 tests (41 cases) against a real Postgres database, covering: notes never reaching clients; client isolation and roles; closing rules (open tasks, unsorted messages, outcome); reassignment reasons and history; "Got it" rules; stale versions (409); triage rules per request state and splitting; replies on closed requests waiting for triage; colleague tasks in their work; tasks needing an owner; redaction of personal data; the exact AI payload sent; the acknowledgement rule.

## Browser and edge-case runs (Playwright)
On a local copy of the full stack, with a fake AI provider:
- **End-to-end flows** as different staff and clients (the Monday threads: Elena's thank-you, Sam's application, the signed form, Sam's new address; AI labels, reassignment, non-owner replies, colleague tasks, client isolation): no console errors or failed API calls.
- **46 API edge cases:** blank and over-long input, unknown users, double "Got it", tasks on closed requests, triage of notes and missing messages, **two simultaneous closes** (one succeeds, one history entry) and **two simultaneous splits** (one new request).
- **Desktop (1440px) and mobile (390px):** full flows without sideways scrolling; a double-clicked Send makes one reply; HTML shows as text; a 200-character word wraps; concurrent edits show "Someone else changed" with Reload; a server outage shows a clear message.
- **Bugs found and fixed:** the current folder didn't refresh on click; a vague error when the server was unreachable; a UI offering actions the server rejected; an AI rule too strict for real thank-yous; on mobile, the conversation squeezed into a narrow column (found on the live site; my mobile check had only looked for sideways scrolling, and now also measures widths).

## User test: not done
The brief asks for someone to attempt a realistic task without a walkthrough. I ran out of time to organise it, and I won't present my own clicking as user feedback.

**Not a substitute, but what exists:** my own reviews of the running app (as the builder, the least representative user), which led to the next-step banner, plain labels, the inbox layout, a visible Close request, tasks open by default, clearer empty states, chat alignment and tasks needing an owner.

**Assumptions to verify:** "Got it" is understood unexplained; people find New & unsorted before My work; the split action is discoverable; the AI label reads as a hint, not an instruction.

**Planned session:** a non-technical person, no walkthrough, told *"You're Maya. Make sure nothing urgent is missed this morning, then finish Sam's application request."* Record clicks, hesitations and quotes separately from my interpretation; fix the top two or three issues.

## How AI was used and checked
- **Tools:** Claude (planning, most code, testing); ChatGPT (AI classification, the faster inbox query, the split rule).
- **I decided** the problem, scope, every decision in [2](2-decisions.md) and what to cut; several came from my reviews above.
- **Checks:** the tests and runs above; `alembic check` (migrations match the models); upgrade and downgrade with data present; health, login, cookie flags, roles, inbox views, AI labels and mobile layout checked on the live site.
- **AI mistakes corrected:** an unsupported claim that Harbour's work arrives mostly by phone (not in the brief); a check that showed actions the server rejected; "no request open" confused with "no open requests"; the mobile layout bug above.

---
[← 7. Rollout and measures](7-rollout-and-measures.md) · [Overview](../README.md) · [9. Gaps and next →](9-gaps-and-next.md)
