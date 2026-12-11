import { useRef, useEffect, useState } from "react";
import { api, ApiError, formatTime } from "../api";
import type { HistoryEvent, Message, Task, Person, RequestDetail as Detail, User } from "../types";
import { nextStep } from "./nextStep";
import { DeferredSection, LoadError, Spinner, useResource } from "../loading";
import Avatar from "../Avatar";
import TriageLabel from "./OpeningLabel";

interface Props {
  id: number;
  me: User;
  staff: Person[];
  onChanged: () => void;       // refresh the list and counts
  onOpen: (id: number) => void; // open another request (links, splits)
  onBack: () => void;           // back to "My work"
}

export default function RequestDetail({ id, me, staff, onChanged, onOpen, onBack }: Props) {
  const base = `/staff/requests/${id}`;
  const overview = useResource<Detail>(base + "?compact=true");
  const r = overview.data;
  useEffect(() => {
    if (r?.triage_label !== "pending" || overview.pending || overview.error) return;
    const timer = setTimeout(overview.retry, 4000);
    return () => clearTimeout(timer);
  }, [r?.triage_label, overview.pending, overview.error, overview.retry]);
  const [sections, setSections] = useState({ messages: 0, tasks: 0, history: 0 });
  const conversation = useResource<Message[]>(base + "/messages", true, sections.messages);
  const mounted = useRef(false);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const [error, setError] = useState<{ message: string; stale: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  // Set when I finish a task a colleague gave me on a request I don't own.
  const [finishedMyTask, setFinishedMyTask] = useState(false);
  const [closing, setClosing] = useState(false);

  function reload() {
    setError(null);
    overview.retry();
    setSections((v) => ({ messages: v.messages + 1, tasks: v.tasks + 1, history: v.history + 1 }));
  }

  /** Run an action that returns the updated request; show its error if it fails. */
  async function act(path: string, body: unknown, method = "POST"): Promise<boolean> {
    setBusy(true);
    setError(null);
    try {
      const updated = await api<Detail>(path + "?compact=true", { method, body });
      onChanged();
      if (!mounted.current) return true;
      if (updated.id !== id) onOpen(updated.id); // a split opens the new request
      else {
        overview.replace(updated);
        setSections((v) => ({
          history: v.history + 1,
          tasks: v.tasks + Number(path.includes("/tasks")),
          messages: v.messages + Number(path.includes("/messages")),
        }));
      }
      return true;
    } catch (e) {
      const err = e as ApiError;
      setError({ message: err.message, stale: err.status === 409 });
      return false;
    } finally {
      setBusy(false);
    }
  }

  if (!r) return overview.error
    ? <LoadError message={overview.error} retry={overview.retry} />
    : <Spinner>Loading request…</Spinner>;
  const isOpen = r.status === "open";
  const handedBack = finishedMyTask && r.my_tasks.length === 0 && r.owner !== null && r.owner.id !== me.id;
  const step = handedBack
    ? { tone: "green" as const, title: "Done. Nothing left for you here.",
        detail: `${r.owner!.name.split(" ")[0]} has it from here. It's no longer in your work list.` }
    : nextStep(r, me.id);
  // When nothing is left, closing is the next step, so show it right under the banner.
  const readyToClose = isOpen && !handedBack && step.tone === "green";

  return (
    <div className="stack">
      <div className="detail-header">
        <div>
        <h2>{r.subject} <span className="muted">#{r.id}</span></h2>
        <div className="small">Client: <strong>{r.client.name}</strong> · opened {formatTime(r.created_at)}</div>
        {r.parent && (
          <p className="small">Continued from <button className="link" onClick={() => onOpen(r.parent!.id)}>
            #{r.parent.id} {r.parent.subject}</button> ({r.parent.status}). Open it for the background.</p>
        )}
        {r.follow_ups.length > 0 && (
          <p className="small">Follow-ups: {r.follow_ups.map((f) => (
            <button key={f.id} className="link" onClick={() => onOpen(f.id)}>#{f.id} {f.subject} ({f.status})</button>
          ))}</p>
        )}
        </div>
        {isOpen && !closing && !readyToClose && (
          <button className="cta-secondary" onClick={() => setClosing(true)}>✓ Close request…</button>
        )}
      </div>

      <div className={`next-step ${step.tone}`}>
        <div>
          <div className="next-label">Next step</div>
          <strong>{step.title}</strong>
          <div className="small">{step.detail}</div>
          {readyToClose && <CloseInline r={r} busy={busy} act={act} base={base} />}
        </div>
        {isOpen && r.owner?.id === me.id && r.unacknowledged && (
          <button className="primary" disabled={busy}
                  onClick={() => act(`${base}/acknowledge`, { version: r.version })}>Got it</button>
        )}
        {handedBack && <button className="primary" onClick={onBack}>Back to my work</button>}

        {isOpen && !r.owner && (
          <button className="primary" disabled={busy}
                  onClick={() => act(`${base}/assign`, { owner_id: me.id, reason: null, version: r.version })}>
            Take it myself
          </button>
        )}
      </div>

      {busy && <Spinner>Saving changes…</Spinner>}
      {overview.pending && <Spinner>Refreshing request…</Spinner>}
      {overview.error && <LoadError message={overview.error} retry={overview.retry} />}
      {error && (
        <div className="error-box" role="alert">
          {error.message}
          {error.stale && <button className="link" onClick={reload}>Reload</button>}
        </div>
      )}
      {isOpen && closing && !readyToClose && (
        <CloseInline r={r} busy={busy} act={act} base={base} onCancel={() => setClosing(false)} />
      )}
      {!isOpen && <div className="outcome"><strong>Outcome:</strong> {r.outcome}</div>}

      <div className="detail-grid">
        <section className="stack conversation-panel">
          <h3 className="panel-title">Conversation with {r.client.name}</h3>
          <TriageLabel value={r.triage_label} />
          {conversation.pending && <Spinner>Loading conversation…</Spinner>}
          {conversation.error && <LoadError message={conversation.error} retry={conversation.retry} />}
          {conversation.data && <Conversation messages={conversation.data} r={r} me={me} staff={staff} busy={busy} act={act} />}
          <Composer busy={busy} act={act} base={base} client={r.client.name.split(" ")[0]}
                    otherOwner={r.owner && r.owner.id !== me.id ? r.owner.name.split(" ")[0] : null} />
        </section>
        <aside className="stack request-panel">
          <div className="panel-title">Request details</div>
          {isOpen && <Ownership r={r} me={me} staff={staff} busy={busy} act={act} base={base} />}
          {isOpen && <DeferredSection<Task[]> title={`Tasks (${r.open_tasks} open)`} path={base + "/tasks"} revision={sections.tasks} defaultOpen>
            {(tasks) => <Tasks tasks={tasks} r={r} me={me} staff={staff} busy={busy} act={act} base={base}
                               onDone={(assigneeId) => assigneeId === me.id && setFinishedMyTask(true)} />}
          </DeferredSection>}
          <DeferredSection<HistoryEvent[]> title="History" path={base + "/history"} revision={sections.history}>
            {(events) => <History events={events} />}
          </DeferredSection>
        </aside>
      </div>
    </div>
  );
}

type Act = (path: string, body: unknown, method?: string) => Promise<boolean>;
interface Part { r: Detail; busy: boolean; act: Act; base: string }

function Ownership({ r, me, staff, busy, act, base }: Part & { me: User; staff: Person[] }) {
  const [ownerId, setOwnerId] = useState<number | "">("");
  const [reason, setReason] = useState("");
  const [due, setDue] = useState(toLocalInput(r.due_at));
  const takingFromSomeoneElse = r.owner !== null && r.owner.id !== me.id;

  async function assign(target: number) {
    if (await act(`${base}/assign`, { owner_id: target, reason: reason || null, version: r.version })) {
      setOwnerId("");
      setReason("");
    }
  }

  return (
    <div className="card stack">
      <div>
        <h3>Request owner</h3>
      </div>
      <div>
        <strong>{r.owner ? r.owner.name : "Nobody yet"}</strong>
        {r.owner?.staff_role && <span className="muted"> · {r.owner.staff_role}</span>}
        {r.owner && (
          <div className="small">{r.unacknowledged ? <span className="warn">Hasn't confirmed yet</span> : `Confirmed ${formatTime(r.acknowledged_at)}`}</div>
        )}
      </div>
      <select value={ownerId} onChange={(e) => setOwnerId(e.target.value ? Number(e.target.value) : "")}>
        <option value="">{r.owner ? "Reassign to…" : "Assign to…"}</option>
        {staff.filter((s) => s.id !== r.owner?.id).map((s) => (
          <option key={s.id} value={s.id}>{s.name}{s.id === me.id ? " (me)" : ""}</option>
        ))}
      </select>
      {ownerId !== "" && takingFromSomeoneElse && (
        <input placeholder={`Why move it from ${r.owner!.name.split(" ")[0]}? e.g. "on leave"`} value={reason}
               onChange={(e) => setReason(e.target.value)} />
      )}
      {ownerId !== "" && (
        <button className="primary" disabled={busy || (takingFromSomeoneElse && !reason.trim())}
                onClick={() => assign(ownerId)}>Confirm</button>
      )}

      <div>
        <h3>Due date</h3>
        <p className="muted small">When we told the client they'd hear back.</p>
      </div>
      <input type="datetime-local" value={due} onChange={(e) => setDue(e.target.value)} />
      {due !== toLocalInput(r.due_at) && (
        <button disabled={busy}
                onClick={() => act(`${base}/due`, { due_at: due ? new Date(due).toISOString() : null, version: r.version })}>
          Save date
        </button>
      )}
    </div>
  );
}

function Conversation({ messages, r, me, staff, busy, act }: Omit<Part, "base"> & { messages: Message[]; me: User; staff: Person[] }) {
  return (
    <div className="stack">
      {messages.map((m) => (
        <div key={m.id} className={`msg ${m.kind === "note" ? "note" : m.kind === "reply" ? "mine" : "theirs"}${m.needs_triage ? " needs" : ""}`}>
          <div className="msg-head">
            <Avatar name={m.author.name} size={28} />
            <span className="msg-from">{m.author.name}</span>
            <span className="muted small">
              {m.kind === "client" ? "client" : m.kind === "reply" ? "Harbour" : "🔒 Private note"}
            </span>
            <span className="muted small msg-time">{formatTime(m.created_at)}</span>
          </div>
          {m.kind === "note" && <div className="note-flag">Only Harbour staff can see this. It is never shown to the client.</div>}
          <div className="body">{m.body}</div>
          {m.kind === "client" && (m.needs_triage || r.status === "closed") && (
            <Triage m={m} r={r} me={me} staff={staff} busy={busy} act={act}
                    brandNew={r.status === "open" && !r.owner && messages.length === 1} />
          )}
        </div>
      ))}
    </div>
  );
}

function Triage({ m, r, me, staff, busy, act, brandNew }: { m: Message; r: Detail; me: User; staff: Person[]; busy: boolean; act: Act; brandNew: boolean }) {
  const [splitting, setSplitting] = useState(false);
  const [subject, setSubject] = useState("");
  const [ownerId, setOwnerId] = useState<number>(me.id);
  const path = `/staff/messages/${m.id}/triage`;

  // Open requests: keep the message. A brand-new request (no owner, only this
  // message) can also be closed as needing no action, e.g. a stray thank-you.
  if (r.status === "open") {
    return <div className="triage">
      <span className="small"><strong>{brandNew ? "New request:" : "New message on this open request."}</strong></span>
      <button disabled={busy} onClick={() => act(path, { decision: "same_request" })}>
        {brandNew ? "Keep as a request" : "Keep on this request"}
      </button>
      {brandNew && (
        <button disabled={busy} onClick={() => act(path, { decision: "no_action" })}>No action needed (close it)</button>
      )}
    </div>;
  }
  if (!m.needs_triage && !splitting) {
    return <button className="link small subtle" onClick={() => setSplitting(true)}>Is this a new question? Move it to a new request</button>;
  }
  return (
    <div className="triage">
      {/* Only the choices the server allows for this request's state. */}
      {m.needs_triage && !splitting && r.status === "closed" && (
        <>
          <span className="small"><strong>Sort this message:</strong></span>
          <button disabled={busy} onClick={() => act(path, { decision: "no_action" })}>No action needed</button>
          <button disabled={busy} onClick={() => act(path, { decision: "same_request" })}>Reopen this request</button>
          <button disabled={busy} onClick={() => setSplitting(true)}>It's a new request…</button>
        </>
      )}
      {splitting && (
        <>
          <input placeholder="Subject of the new request" value={subject} onChange={(e) => setSubject(e.target.value)} className="grow" />
          <select value={ownerId} onChange={(e) => setOwnerId(Number(e.target.value))}>
            {staff.map((s) => <option key={s.id} value={s.id}>{s.name}{s.id === me.id ? " (me)" : ""}</option>)}
          </select>
          <button className="primary" disabled={busy || !subject.trim()}
                  onClick={() => act(path, { decision: "new_request", subject, owner_id: ownerId })}>Create</button>
          <button className="link" onClick={() => setSplitting(false)}>Cancel</button>
        </>
      )}
    </div>
  );
}

function Tasks({ tasks, r, me, staff, busy, act, base, onDone }: Part & { tasks: Task[]; me: User; staff: Person[]; onDone: (assigneeId: number | null) => void }) {
  const [description, setDescription] = useState("");
  const [waitingOn, setWaitingOn] = useState<"us" | "client">("us");
  const [assignee, setAssignee] = useState<number | "">("");
  const [cancelling, setCancelling] = useState<number | null>(null);
  const [cancelReason, setCancelReason] = useState("");

  async function add() {
    if (await act(`${base}/tasks`, { description: description.trim(), waiting_on: waitingOn,
                                      assignee_id: waitingOn === "us" && assignee ? assignee : null })) {
      setDescription("");
      setAssignee("");
    }
  }

  return (
    <div className="card stack">
      <p className="muted small">What must happen before this can be closed.</p>
      {!r.owner && <div className="stack">
        <p className="muted small">A request needs an owner before you can add tasks.</p>
        <button disabled={busy} onClick={() => act(`${base}/assign`, { owner_id: me.id, version: r.version })}>
          Take ownership to add tasks
        </button>
      </div>}
      {r.owner && tasks.length === 0 && <p className="muted small">No open tasks.</p>}
      {tasks.map((t) => (
        <div key={t.id} className={`task ${t.status}`}>
          <span className="grow">
            {t.description}
            <span className="muted small"> · {t.waiting_on === "client" ? "from the client" : t.assignee ? t.assignee.name : "Harbour"}</span>
            {t.status === "cancelled" && <span className="muted small"> · cancelled: {t.cancel_reason}</span>}
          </span>
          {t.status === "open" && cancelling !== t.id && (
            <>
              <button disabled={busy} onClick={async () => {
                if (await act(`${base}/tasks/${t.id}`, { status: "done" }, "PATCH")) onDone(t.assignee?.id ?? null);
              }}>Done</button>
              <button className="link" onClick={() => setCancelling(t.id)}>Cancel</button>
            </>
          )}
          {cancelling === t.id && (
            <>
              <input placeholder="Why is it no longer needed?" value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} />
              <button disabled={busy || !cancelReason.trim()} onClick={async () => {
                if (await act(`${base}/tasks/${t.id}`, { status: "cancelled", cancel_reason: cancelReason }, "PATCH")) {
                  setCancelling(null); setCancelReason("");
                }
              }}>Cancel task</button>
              <button className="link" onClick={() => setCancelling(null)}>Keep</button>
            </>
          )}
          {t.status === "done" && <span className="chip green">Done</span>}
        </div>
      ))}
      {r.owner && <form className="stack" onSubmit={(e) => { e.preventDefault(); if (!busy && description.trim()) void add(); }}>
        <label>Task description
          <input placeholder="e.g. Signed form" required maxLength={300} value={description} onChange={(e) => setDescription(e.target.value)} />
        </label>
        <label>Who needs to act?
          <select value={waitingOn} onChange={(e) => setWaitingOn(e.target.value as "us" | "client")}>
            <option value="us">Harbour does it</option>
            <option value="client">Client sends it</option>
          </select>
        </label>
        {waitingOn === "us" && (
          <label>Assigned to
            <select value={assignee} onChange={(e) => setAssignee(e.target.value ? Number(e.target.value) : "")}>
              <option value="">The owner</option>
              {staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </label>
        )}
        <button className="primary" type="submit" disabled={busy || !description.trim()}>Add task</button>
      </form>}
    </div>
  );
}

function Composer({ busy, act, base, client, otherOwner }: { busy: boolean; act: Act; base: string; client: string; otherOwner: string | null }) {
  const [kind, setKind] = useState<"reply" | "note">("reply");
  const [body, setBody] = useState("");
  return (
    <div className={`card stack composer ${kind}`}>
      <div className="row-inline">
        <label className="radio"><input type="radio" checked={kind === "reply"} onChange={() => setKind("reply")} /> Reply to {client}</label>
        <label className="radio"><input type="radio" checked={kind === "note"} onChange={() => setKind("note")} /> Note to colleagues (private)</label>
      </div>
      <textarea rows={3} value={body} onChange={(e) => setBody(e.target.value)}
                placeholder={kind === "reply" ? `${client} will see this.` : `Only Harbour staff will see this. ${client} never will.`} />
      {kind === "reply" && otherOwner && (
        <p className="warn-box small">
          {otherOwner} owns this request. If you reply, {client} hears from you, and {otherOwner} will see it in the history.
          To take it over instead, reassign it to yourself.
        </p>
      )}
      <div>
        <button className="primary" disabled={busy || !body.trim()}
                onClick={async () => { if (await act(`${base}/messages`, { kind, body })) setBody(""); }}>
          {kind === "reply" ? (otherOwner ? `Reply anyway` : `Send to ${client}`) : "Save private note"}
        </button>
      </div>
    </div>
  );
}

/** One row: outcome + Close. Shows what blocks closing instead, if anything does. */
function CloseInline({ r, busy, act, base, onCancel }: Part & { onCancel?: () => void }) {
  const [outcome, setOutcome] = useState("");
  const blockers = [
    r.open_tasks > 0 && `${r.open_tasks} task${r.open_tasks > 1 ? "s" : ""} still open`,
    r.unsorted_messages && "a client message still needs sorting",
  ].filter(Boolean) as string[];

  if (blockers.length > 0) {
    return (
      <div className="close-inline blocked small">
        <span>Can't close yet: {blockers.join(", ")}.</span>
        {onCancel && <button className="link" onClick={onCancel}>OK</button>}
      </div>
    );
  }
  return (
    <div className="close-inline">
      <input id="outcome" value={outcome} onChange={(e) => setOutcome(e.target.value)} autoFocus={!!onCancel}
             placeholder="What was achieved? e.g. Signed form received" />
      <button className="cta-primary" disabled={busy || !outcome.trim()}
              onClick={() => act(`${base}/close`, { outcome, version: r.version })}>Close request</button>
      {onCancel && <button className="link" onClick={onCancel}>Cancel</button>}
    </div>
  );
}

const DESCRIBE: Record<string, (e: HistoryEvent) => string> = {
  created: (e) => e.data.from_request_id ? `created this from #${e.data.from_request_id}` : "created the request",
  assigned: (e) => `assigned it to ${e.data.to_name}`,
  reassigned: (e) => `moved it from ${e.data.from_name} to ${e.data.to_name}${e.data.reason ? `: "${e.data.reason}"` : ""}`,
  acknowledged: () => "confirmed they've got it",
  due_set: (e) => e.data.due_at ? `set the due date to ${formatTime(String(e.data.due_at))}` : "removed the due date",
  task_added: (e) => `added task "${e.data.task}"`,
  task_done: (e) => `finished task "${e.data.task}"`,
  task_cancelled: (e) => `cancelled task "${e.data.task}": ${e.data.reason}`,
  replied: (e) => e.data.by_owner === false && e.data.owner_name ? `replied to the client (owner: ${e.data.owner_name})` : "replied to the client",
  note_added: () => "added an internal note",
  client_message: () => "sent a message",
  triaged: (e) => e.data.decision === "no_action" ? "marked a message as needing no action" : "kept a message on this request",
  reopened: () => "reopened the request",
  split: (e) => `moved a message to new request #${e.data.new_request_id} "${e.data.subject}"`,
  closed: (e) => `closed it: "${e.data.outcome}"`,
};

function History({ events }: { events: HistoryEvent[] }) {
  return (
      <ul className="history" aria-label="Request history" tabIndex={0}>
        {events.map((e) => (
          <li key={e.id}>
            <span className="muted small">{formatTime(e.created_at)}</span>{" "}
            <strong>{e.actor.name}</strong> {(DESCRIBE[e.type] ?? (() => e.type))(e)}
          </li>
        ))}
      </ul>
  );
}

function toLocalInput(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
