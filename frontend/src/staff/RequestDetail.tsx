import { useEffect, useRef, useState } from "react";
import { api, ApiError, formatTime } from "../api";
import type { HistoryEvent, Message, Person, RequestDetail as Detail, User } from "../types";
import { nextStep } from "./nextStep";

interface Props {
  id: number;
  me: User;
  staff: Person[];
  onChanged: () => void;       // refresh the list and counts
  onOpen: (id: number) => void; // open another request (links, splits)
  onBack: () => void;           // back to "My work"
}

export default function RequestDetail({ id, me, staff, onChanged, onOpen, onBack }: Props) {
  const [r, setR] = useState<Detail | null>(null);
  const [error, setError] = useState<{ message: string; stale: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  // Set when I finish a task a colleague gave me on a request I don't own.
  const [finishedMyTask, setFinishedMyTask] = useState(false);
  const [closing, setClosing] = useState(false);

  const load = () => api<Detail>(`/staff/requests/${id}`).then(setR).then(() => setError(null));
  useEffect(() => { load(); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Run an action that returns the updated request; show its error if it fails. */
  async function act(path: string, body: unknown, method = "POST"): Promise<boolean> {
    setBusy(true);
    setError(null);
    try {
      const updated = await api<Detail>(path, { method, body });
      onChanged();
      if (updated.id !== id) onOpen(updated.id); // a split opens the new request
      else setR(updated);
      return true;
    } catch (e) {
      const err = e as ApiError;
      setError({ message: err.message, stale: err.status === 409 });
      return false;
    } finally {
      setBusy(false);
    }
  }

  if (!r) return <p className="muted">Loading…</p>;
  const base = `/staff/requests/${r.id}`;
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
        </div>
        {isOpen && r.owner?.id === me.id && r.unacknowledged && (
          <button className="primary" disabled={busy}
                  onClick={() => act(`${base}/acknowledge`, { version: r.version })}>Got it</button>
        )}
        {handedBack && <button className="primary" onClick={onBack}>Back to my work</button>}
        {readyToClose && (
          <button className="cta-primary" onClick={() => document.getElementById("outcome")?.focus()}>✓ Close request</button>
        )}
        {isOpen && !r.owner && (
          <button className="primary" disabled={busy}
                  onClick={() => act(`${base}/assign`, { owner_id: me.id, reason: null, version: r.version })}>
            Take it myself
          </button>
        )}
      </div>

      {error && (
        <div className="error-box">
          {error.message}
          {error.stale && <button className="link" onClick={load}>Reload</button>}
        </div>
      )}
      {isOpen && (closing || readyToClose) && (
        <CloseBox r={r} busy={busy} act={act} base={base} onCancel={readyToClose ? undefined : () => setClosing(false)} />
      )}
      {!isOpen && <div className="outcome"><strong>Outcome:</strong> {r.outcome}</div>}

      <div className="detail-grid">
        <section className="stack conversation-panel">
          <Conversation r={r} me={me} staff={staff} busy={busy} act={act} />
          <Composer busy={busy} act={act} base={base} client={r.client.name.split(" ")[0]}
                    otherOwner={r.owner && r.owner.id !== me.id ? r.owner.name.split(" ")[0] : null} />
        </section>
        <aside className="stack request-panel">
          <div className="panel-title">Request details</div>
          {isOpen && <Ownership r={r} me={me} staff={staff} busy={busy} act={act} base={base} />}
          {isOpen && <Tasks r={r} staff={staff} busy={busy} act={act} base={base}
                            onDone={(assigneeId) => assigneeId === me.id && setFinishedMyTask(true)} />}
          <History events={r.events} />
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

function Conversation({ r, me, staff, busy, act }: Omit<Part, "base"> & { me: User; staff: Person[] }) {
  return (
    <div className="stack">
      <div className="panel-title">Conversation with {r.client.name}</div>
      {r.messages.map((m) => (
        <div key={m.id} className={`msg ${m.kind === "note" ? "note" : m.kind === "reply" ? "mine" : "theirs"}${m.needs_triage ? " needs" : ""}`}>
          <div className="small muted">
            {m.kind === "note" ? "Internal note, never shown to the client · " : ""}
            {m.kind === "client" ? `${m.author.name} (client)` : m.kind === "reply" ? `${m.author.name} (Harbour)` : m.author.name}
            {" · "}{formatTime(m.created_at)}
          </div>
          <div className="body">{m.body}</div>
          {m.kind === "client" && (m.needs_triage || r.status === "open") && (
            <Triage m={m} r={r} me={me} staff={staff} busy={busy} act={act} />
          )}
        </div>
      ))}
    </div>
  );
}

function Triage({ m, r, me, staff, busy, act }: { m: Message; r: Detail; me: User; staff: Person[]; busy: boolean; act: Act }) {
  const [splitting, setSplitting] = useState(false);
  const [subject, setSubject] = useState("");
  const [ownerId, setOwnerId] = useState<number>(me.id);
  const path = `/staff/messages/${m.id}/triage`;

  if (!m.needs_triage && !splitting) {
    return <button className="link small subtle" onClick={() => setSplitting(true)}>Is this a new question? Move it to a new request</button>;
  }
  return (
    <div className="triage">
      {m.needs_triage && !splitting && (
        <>
          <span className="small"><strong>Sort this message:</strong></span>
          <button disabled={busy} onClick={() => act(path, { decision: "no_action" })}>No action needed</button>
          <button disabled={busy} onClick={() => act(path, { decision: "same_request" })}>
            {r.status === "closed" ? "Reopen this request" : "Keep on this request"}
          </button>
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

function Tasks({ r, staff, busy, act, base, onDone }: Part & { staff: Person[]; onDone: (assigneeId: number | null) => void }) {
  const [description, setDescription] = useState("");
  const [waitingOn, setWaitingOn] = useState<"us" | "client">("us");
  const [assignee, setAssignee] = useState<number | "">("");
  const [cancelling, setCancelling] = useState<number | null>(null);
  const [cancelReason, setCancelReason] = useState("");

  async function add() {
    if (await act(`${base}/tasks`, { description, waiting_on: waitingOn, assignee_id: assignee || null })) {
      setDescription("");
      setAssignee("");
    }
  }

  return (
    <div className="card stack">
      <div><h3>Tasks</h3><p className="muted small">What must happen before this can be closed.</p></div>
      {!r.owner && <p className="muted small">Assign a request owner first.</p>}
      {r.owner && r.tasks.length === 0 && <p className="muted small">No open tasks.</p>}
      {r.tasks.map((t) => (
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
      {r.owner && <div className="row-inline">
        <input placeholder="e.g. Signed form" value={description} onChange={(e) => setDescription(e.target.value)} className="grow" />
        <select value={waitingOn} onChange={(e) => setWaitingOn(e.target.value as "us" | "client")}>
          <option value="us">Harbour does it</option>
          <option value="client">Client sends it</option>
        </select>
        {waitingOn === "us" && (
          <select value={assignee} onChange={(e) => setAssignee(e.target.value ? Number(e.target.value) : "")}>
            <option value="">The owner</option>
            {staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        )}
        <button disabled={busy || !description.trim()} onClick={add}>Add</button>
      </div>}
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

function CloseBox({ r, busy, act, base, onCancel }: Part & { onCancel?: () => void }) {
  const [outcome, setOutcome] = useState("");
  const box = useRef<HTMLDivElement>(null);
  // It appears when the last task is done, possibly off-screen: bring it into view.
  useEffect(() => { box.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }); }, []);
  const blockers = [
    r.open_tasks > 0 && `${r.open_tasks} task${r.open_tasks > 1 ? "s" : ""} still open`,
    r.messages.some((m) => m.needs_triage) && "a client message still needs sorting",
  ].filter(Boolean) as string[];
  return (
    <div ref={box} className="card stack close-box">
      <div><h3>Close this request</h3><p className="muted small">Close when the client's need is met, not just when you've replied.</p></div>
      {blockers.length > 0
        ? <p className="muted small">Can't close yet: {blockers.join(", ")}.</p>
        : null}
      <textarea id="outcome" rows={2} value={outcome} onChange={(e) => setOutcome(e.target.value)} placeholder="What was achieved? e.g. Signed form received" />
      <div>
        <button disabled={busy || !outcome.trim() || blockers.length > 0}
                onClick={() => act(`${base}/close`, { outcome, version: r.version })}>Close request</button>
        {onCancel && <button className="link" onClick={onCancel}>Not yet</button>}
      </div>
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
    <details className="card">
      <summary>History ({events.length})</summary>
      <ul className="history">
        {events.map((e) => (
          <li key={e.id}>
            <span className="muted small">{formatTime(e.created_at)}</span>{" "}
            <strong>{e.actor.name}</strong> {(DESCRIBE[e.type] ?? (() => e.type))(e)}
          </li>
        ))}
      </ul>
    </details>
  );
}

function toLocalInput(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
