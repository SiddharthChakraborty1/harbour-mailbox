[← 3. Architecture](3-architecture.md) · **4. Security and privacy** · [5. AI classification →](5-ai-classification.md)

# 4. Security and privacy

## Guaranteed and tested
- **Notes never reach clients:** excluded in the client query **and** absent from the client response schemas.
- **Clients are isolated:** ownership is part of every client query; another client's request returns **404** for reading and writing.
- **Roles:** staff-only and client-only APIs (403); logged-out users and tampered cookies get 401.
- **Passwords** hashed with bcrypt; the login error doesn't reveal which emails exist.
- **Session cookie:** `httpOnly` (JavaScript can't read it), `Secure`, `SameSite=Lax`, host-only.
- **Input:** HTML and scripts in messages are shown as plain text, never executed; length limits on every field.
- **History is append-only** in the application (no edit or delete endpoints).

## Known gaps
- Sessions are signed tokens valid for 8 hours and **can't be revoked early**. Fix: a session version per user, checked on each request.
- **No login rate limit.**
- History is protected by the application only; database permissions and a hash chain would make it tamper-evident.
- **Data location:** the demo database is in Singapore. UK client data would live in a UK region (e.g. Azure UK South) under UK GDPR, with encryption at rest.
- The Render API address is public; every endpoint still needs login and the right role.

---
[← 3. Architecture](3-architecture.md) · [Overview](../README.md) · [5. AI classification →](5-ai-classification.md)
