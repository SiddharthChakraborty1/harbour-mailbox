[← 5. AI classification](5-ai-classification.md) · **6. Future changes** · [7. Rollout and measures →](7-rollout-and-measures.md)

# 6. Future changes the design is ready for

## A. Joint access for partners (T4: Oliver asking for Elena's documents)
Elena: *"My partner can see our joint paperwork. That doesn't mean they can see everything I send you."*
- **Data:** table `request_participants (request_id, client_id, added_by, reason, created_at)`; additive, existing requests simply have none.
- **Code:** one access rule changes (`services.get_client_request` and the client list query): main client **or** participant. Staff share/unshare endpoints write `access_granted` / `access_removed` events with a reason. Notes stay hidden from every client.
- **Tests:** Oliver sees the shared request, still gets 404 on Elena's others, never sees notes.

## B. Email in and out (the brief's "mailbox")
Email plugs into the **same service functions** as the portal; ownership, triage, tasks and closing don't change.

**Inbound**
1. The provider calls a signed webhook (`POST /api/inbound-email`); store the raw email, answer fast.
2. Dedupe by `Message-ID` (unique column).
3. Strip quoted history and signatures; record SPF/DKIM results.
4. Match the sender to a client; an **unknown sender goes to a person**, never auto-attached.
5. Find the request from `In-Reply-To`/`References`, else a signed reply token, else create a new one; **never trust the subject alone**, and the sender must match that request's client.
6. Call `client_create_request` or `client_add_message`; a message on a closed request goes to triage, as in the portal.

**Outbound:** a reply is saved with an outbox row in one transaction; a worker sends it with its own `Message-ID` and `In-Reply-To`, so it threads in the client's mailbox. **Only replies can enter the outbox, never notes.** Delivery results update the message, solving T6, Noor's reply with unknown delivery ("Reply to Noor failed to send").

**Data (additive):** `messages.channel`, `external_message_id` (unique), `in_reply_to`, `delivery_status`; tables `client_emails`, `outbox`. Existing messages become `channel = portal`.

**Client replies to an old email with a new question:** the headers point to the old, closed request, so it goes to triage and staff split it into a linked request. Nothing is sent on the client's behalf; their message is only filed against new work. Later replies follow whichever email the client answers.

---
[← 5. AI classification](5-ai-classification.md) · [Overview](../README.md) · [7. Rollout and measures →](7-rollout-and-measures.md)
