[← 5. AI classification](5-ai-classification.md) · **6. Future changes** · [7. Rollout and measures →](7-rollout-and-measures.md)

# 6. Future changes the design is ready for

## A. Joint access for partners (T4)
Elena: *"My partner can see our joint paperwork. That doesn't mean they can see everything I send you."*

- **Data:** new table `request_participants (request_id, client_id, added_by, reason, created_at)`. Additive migration; existing requests simply have no participants.
- **Code:** one access rule changes, in `services.get_client_request` and the client list query: "main client **or** participant". Staff endpoints to share or unshare a request, each writing an `access_granted` / `access_removed` event with a reason. Notes stay hidden from every client.
- **Tests:** Oliver sees the shared joint-paperwork request; still gets 404 on Elena's others; never sees notes.

## B. Email in and out (the brief's "mailbox")
Clients use the portal today. Email plugs into **the same service functions**; nothing in ownership, triage, tasks or closing changes.

**Inbound:**
1. The provider notifies a signed webhook (`POST /api/inbound-email`); the raw email is stored and the webhook answered quickly.
2. **Dedupe** by `Message-ID` (unique column).
3. Strip quoted history and signatures; record the sender checks (SPF/DKIM).
4. **Who is it from?** Match the sender to a client. An **unknown sender goes to a person**, never auto-attached to a client.
5. **Which request?** `In-Reply-To` / `References` → the request our earlier email came from; else a signed reply token; else a new request. **Never the subject alone.** The sender must also match that request's client.
6. Hand over to `client_create_request` or `client_add_message`. A message on a closed request goes to triage, exactly as in the portal.

**Outbound:** a reply is saved with an outbox row in the same transaction; a worker sends it with its own `Message-ID` and `In-Reply-To`, so it threads in the client's mailbox. **Only replies can enter the outbox, never notes.** Delivery results update the message, which solves **T6** ("Reply to Noor failed to send").

**Data:** `messages.channel`, `external_message_id` (unique), `in_reply_to`, `delivery_status`; tables `client_emails`, `outbox`. All additive; existing messages become `channel = portal`.

**A client replying to an old email with a new question:** the headers point to the old, closed request, so it goes to triage, and staff split it into a linked new request. Nothing is sent on the client's behalf; their message stays theirs, just filed against new work. Later replies follow whichever email the client answers.

---
[← 5. AI classification](5-ai-classification.md) · [Overview](../README.md) · [7. Rollout and measures →](7-rollout-and-measures.md)
