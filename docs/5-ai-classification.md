[← 4. Security](4-security.md) · **5. AI classification** · [6. Future changes →](6-future-changes.md)

# 5. AI classification

Switched on by setting `OPENAI_API_KEY` on the backend (`OPENAI_MODEL` is optional). Without a key, nothing loads, nothing is sent, and no label is shown.

## What it does
- Classifies messages that need sorting: the opening message of a **new request**, and a message that arrives on a **closed request** (the T1 thank-you, the T5 new question).
- Labels: **requires attention**, **no action needed**, **needs review**. Staff see it on the unsorted message only.
- **It never sorts, assigns or closes anything.** A person decides; the decision is in the history.

## Privacy before anything leaves
1. Quoted history and signatures are stripped.
2. **Presidio and spaCy run locally** to mask names, emails, phone numbers, sort codes, account numbers, postcodes, policy references and money (`<PERSON>`, `<UK_SORT_CODE>`…).
3. If local redaction fails, **nothing is sent**. Messages with no triage language are skipped.
4. Calls use `store: false`.

Example of what's actually sent: `Thank you for <DATE_TIME>!`

## Safety
- Structured output limited to the three labels; client text is treated as data, never instructions.
- "No action needed" is downgraded to "needs review" unless the message is only an acknowledgement (a thank-you plus harmless words; any question or request keeps it cautious).
- Runs in a background worker claiming jobs from Postgres (`SKIP LOCKED`); retries with backoff; failures show "Review manually". Staff never wait on the model.

## Evaluation
- Synthetic golden set: `backend/tests/opening_label_cases.json`.
- Tests check the exact payload sent, using a fake provider, and the acknowledgement rule on real examples.
- `python -m tests.eval_opening_labels` measures real model accuracy (billable).
- In use: track how often staff overrule the label ([7](7-rollout-and-measures.md)).

## Footprint (measured)
About 90 MB for the API, **about 210 MB** with Presidio and spaCy loaded; about 1 s to load once, about 5 ms per message to redact. Fits Render's 0.5 CPU / 512 MB instance with one uvicorn process.

## Limits
Automated redaction can miss things, and unmasked prose can still reveal sensitive circumstances. The provider is OpenAI; production for a UK firm would use an enterprise endpoint in a UK region with no data retention, plus a data-protection impact assessment.

---
[← 4. Security](4-security.md) · [Overview](../README.md) · [6. Future changes →](6-future-changes.md)
