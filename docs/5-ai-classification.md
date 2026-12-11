[← 4. Security](4-security.md) · **5. AI classification** · [6. Future changes →](6-future-changes.md)

# 5. AI classification

On when `OPENAI_API_KEY` is set (`OPENAI_MODEL` optional). Without a key nothing loads, nothing is sent, no label shows.

**What it does:** classifies the opening message of a **new request** and any message arriving on a **closed request** (Elena's thank-you in T1, Sam's new question in T5) as *requires attention*, *no action needed* or *needs review*. Staff see it on the unsorted message only. It never sorts, assigns or closes; a person decides, and that's recorded.

**Privacy before sending**
1. Strip quoted history and signatures.
2. **Presidio + spaCy, locally**, mask names, emails, phones, sort codes, account numbers, postcodes, policy references and money (`<PERSON>`, `<UK_SORT_CODE>`…).
3. If redaction fails, **nothing is sent**; messages with no triage language are skipped.
4. Calls use `store: false`. Example of what's sent: `Thank you for <DATE_TIME>!`

**Safety:** output limited to the three labels; client text is treated as data, not instructions; "no action needed" becomes "needs review" unless the message is only an acknowledgement (a thank-you plus harmless words). A background worker claims jobs from Postgres (`SKIP LOCKED`) with retries and backoff, so staff never wait; failures show "Review manually".

**Evaluation:** a synthetic golden set (`backend/tests/opening_label_cases.json`); tests check the exact payload sent (fake provider) and the acknowledgement rule; `python -m tests.eval_opening_labels` measures real accuracy (billable). In use, track how often staff overrule the label ([7](7-rollout-and-measures.md)).

**Footprint (measured):** about 90 MB for the API, about 210 MB with Presidio and spaCy; about 1 s to load once, about 5 ms per message. Fits Render's 0.5 CPU / 512 MB with one uvicorn process.

**Limits:** redaction can miss things, and unmasked prose can still reveal sensitive circumstances. For a UK firm, production would use an enterprise endpoint in a UK region with no data retention, plus a data-protection impact assessment.

---
[← 4. Security](4-security.md) · [Overview](../README.md) · [6. Future changes →](6-future-changes.md)
