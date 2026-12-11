[← 7. Rollout and measures](7-rollout-and-measures.md) · **8. Testing, user feedback and AI use** · [9. Gaps and next →](9-gaps-and-next.md)

# 8. Testing, user feedback and AI use

## Automated tests (`backend/tests`)
21 tests (41 cases, as some run over many examples) against a real Postgres database:
- notes never reach a client; clients can't see or write to each other's requests; role checks
- closing rules (open tasks, unsorted messages, outcome required)
- reassignment needs a reason and is recorded; "Got it" rules; stale versions get 409
- triage rules per request state; splitting; a reply on a closed request waits for triage
- tasks for colleagues appear in their work; tasks need an owner
- redaction of personal data; the exact payload sent to the AI provider; the acknowledgement rule

## Browser and edge-case runs (Playwright)
Run against a local copy of the full stack, with the AI provider replaced by a fake:
- **End-to-end flows** as different staff and clients: T1, T2, T3, T5 and the AI label, reassignment, non-owner replies, tasks for colleagues, client isolation. No console errors or failed API calls.
- **46 API edge cases:** blank and over-long input, unknown users, double "Got it", tasks on closed requests, notes and missing messages sent to triage, **two simultaneous closes** (one succeeds, one history entry) and **two simultaneous splits** (one new request).
- **Desktop (1440px) and mobile (390px):** full flows with no sideways scrolling; a double-clicked Send creates one reply; HTML in messages shows as text; a 200-character word wraps; two people editing the same request see "Someone else changed" with Reload; the server going down shows a clear message.
- **Bugs this found and fixed:** clicking the current folder didn't refresh it; a vague "Something went wrong (500)" when the server was unreachable; earlier, a UI offering actions the server rejected, and an AI rule too strict for a real thank-you.

## User test: status
**Not done with a fresh user.** The brief asks for someone to attempt a realistic task without a walkthrough; I ran out of time to organise that session, and I'm not going to present my own clicking as user feedback.

What I have instead, clearly **not** a substitute:
- **My own reviews of the running app** (I built it, so I'm the least representative user). These led to: the next-step banner, plain labels, the inbox layout, moving "Close request" out of the side panel, tasks open by default, clearer empty states, chat alignment, and tasks needing an owner.
- **Assumptions still to verify with a real user:** that "Got it" is understood without explanation; that people find "New & unsorted" before "My work"; that the split action is discoverable; that the AI label is read as a hint, not an instruction.

**How the session would run:** a non-technical person, no walkthrough. Task: *"You're Maya. Make sure nothing urgent is missed this morning, then finish Sam's application request."* Record what they click, where they hesitate and what they say, kept separate from my interpretation; then fix the top two or three issues.

## How AI was used to build this, and how I checked it
- **Tools:** Claude (planning, most of the code, testing) and ChatGPT (the AI classification feature, the faster inbox query, the split rule).
- **What I decided:** the problem and scope, every decision in [2](2-decisions.md), and what to cut. Several came from my review of the running app (above).
- **How output was checked:** the tests and browser runs above; `alembic check` to confirm migrations match the models; upgrade and downgrade tested with data present; health, login, cookie flags, roles and all inbox views checked against the live site.
- **Where AI was wrong and I corrected it:** an unsupported claim that Harbour's work mostly arrives by phone (not in the brief); a check that showed actions the server rejected; wording that confused "no request open" with "no open requests".

---
[← 7. Rollout and measures](7-rollout-and-measures.md) · [Overview](../README.md) · [9. Gaps and next →](9-gaps-and-next.md)
