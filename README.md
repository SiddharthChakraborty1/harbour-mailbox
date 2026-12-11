# Harbour Mailbox

A shared workspace for Harbour's eight staff that makes sure **no client request is forgotten**: each request has one accountable owner, a list of what's still outstanding, and closes with a written outcome.

**Live demo:** https://harbour.techside.in. Click any demo account on the login page (password `harbour-demo`). Staff: Priya (operations lead), Leo (adviser), Maya (service associate), Tom (adviser). Clients: Elena, Sam, Oliver (Elena's partner), Noor. The data is the brief's "Monday morning" sample (T1 to T6).

**The problem:** nothing at Harbour records who owns the work, what's still outstanding and who we're waiting on, so a read or answered email looks the same as finished work. In the brief's words: *"Sometimes the conversation ends before the work does."*

## User story: Maya's Monday morning

> **As** a service associate sharing one inbox with seven colleagues, **I want** to see only what needs me, and know when something is truly finished, **so that** no client waits because everyone assumed someone else had it.

1. **Maya logs in** and lands on **My work**: her requests and the tasks colleagues gave her, most urgent first. She doesn't open every unread message to find out what needs her.
2. She opens **New & unsorted**: what nobody owns yet, and messages that arrived on finished work. Next to these messages **Maya sees their AI classification**, so she can tell at a glance what needs her and what doesn't:
   - Elena's "URGENT – thank you, I've found it now!" → **AI classification: No action needed**
   - Sam's "Also, I've moved. Where should I send my new address?" → **AI classification: Requires attention**
3. Sam's application (**T2**) is due tomorrow with no owner. She clicks **Take it myself**; from now on everyone can see it's hers.
4. She **replies to Sam** and adds a task, **"Signed form, client sends it"**. The request now reads **"Waiting on Sam"** and **can't be closed** until the form arrives (**T3**: answered is not done).
5. Elena's **"URGENT – thank you, I've found it now!"** (**T1**) landed on a finished request. It didn't reopen anything. The AI marked it **No action needed**, despite the "URGENT"; Maya agrees and dismisses it in one click.
6. Sam replied to last month's closed thread with **"Also, I've moved. Where should I send my new address?"** (**T5**). The AI marked it **Requires attention**. Maya moves it to **a new request linked to the old one**, so the old outcome stays true and the background is one click away.
7. Oliver asks for "everything you have for Elena" (**T4**). Maya leaves a **private note** for Leo; Oliver can never see it, or any of Elena's requests.
8. When Sam's form arrives, Maya marks the task done and **closes the request with what was achieved**, not just "replied".

Every step is recorded in the request's **history**: who, what, when and why.

### Where AI helps, and where it deliberately doesn't

| AI does | AI never does |
|---|---|
| Classify each message that needs sorting: requires attention / no action needed / needs review | Sort, assign, reply or close. A person decides, and it's recorded |
| See only text redacted **locally** first (names, emails, phones, sort codes, accounts, postcodes, amounts), e.g. `Thank you for <DATE_TIME>!` | Receive anything if redaction fails |
| Stay cautious: "no action needed" only for a plain acknowledgement | Show anything to clients |

Optional (switched on by an API key), runs in the background, tested against a golden set. Details: [AI classification](docs/5-ai-classification.md).

## Wiki

1. [Problem and scope](docs/1-problem-and-scope.md): evidence, coverage of the brief, what's not built, the rejected solution
2. [Decisions](docs/2-decisions.md): each decision, the alternative rejected, why, and the trade-off
3. [Architecture and tech stack](docs/3-architecture.md): stack, where state lives, main trade-off, concurrency, deployment
4. [Security and privacy](docs/4-security.md): guarantees and known gaps
5. [AI classification](docs/5-ai-classification.md): behaviour, redaction, safety, evaluation, footprint
6. [Future changes](docs/6-future-changes.md): joint access and email, with code and data changes
7. [Rollout and measures](docs/7-rollout-and-measures.md): adoption around existing habits, and how we'd know it helps
8. [Testing, user feedback and AI use](docs/8-testing-and-ai-use.md)
9. [Known gaps and next priority](docs/9-gaps-and-next.md)
10. [Running it locally](docs/running.md)
