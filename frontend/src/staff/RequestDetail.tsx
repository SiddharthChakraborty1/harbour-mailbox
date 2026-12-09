import { useEffect, useState } from "react";
import { api, ApiError, formatTime } from "../api";
import type { HistoryEvent, Message, Person, RequestDetail as Detail, User } from "../types";
import { StateChips } from "./StaffApp";

interface Props {
  id: number;
  me: User;
  staff: Person[];
  onChanged: () => void;       // refresh the list and counts
  onOpen: (id: number) => void; // open another request (links, splits)
}

export default function RequestDetail({ id, me, staff, onChanged, onOpen }: Props) {
  const [r, setR] = useState<Detail | null>(null);
  const [error, setError] = useState<{ message: string; stale: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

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

  return (
    <div className="stack">
      <div>
        <h2>{r.subject} <span className="muted">#{r.id}</span></h2>
        <div className="small">Client: <strong>{r.client.name}</strong> · opened {formatTime(r.created_at)}</div>
        <div className="chips"><StateChips r={r} /></div>
        {r.parent && (
          <p className="small">Continued from <button className="link" onClick={() => onOpen(r.parent!.id)}>
            #{r.parent.id} {r.parent.subject}</button> ({r.parent.status})</p>
        )}
        {r.follow_ups.length > 0 && (
          <p className="small">Follow-ups: {r.follow_ups.map((f) => (
            <button key={f.id} className="link" onClick={() => onOpen(f.id)}>#{f.id} {f.subject} ({f.status})</button>
          ))}</p>
        )}
      </div>

      {error && (
        <div className="error-box">
          {error.message}
          {error.stale && <button className="link" onClick={load}>Reload</button>}
        </div>
      )}

      {!isOpen && <div className="outcome"><strong>Closed.</strong> Outcome: {r.outcome}</div>}

      {isOpen && <Ownership r={r} me={me} staff={staff} busy={busy} act={act} base={base} />}

      <Conversation r={r} me={me} staff={staff} busy={busy} act={act} />

      {isOpen && <Tasks r={r} staff={staff} busy={busy} act={act} base={base} />}

      <Composer busy={busy} act={act} base={base} />

      {isOpen && <CloseBox r={r} busy={busy} act={act} base={base} />}

      <History events={r.events} />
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
      <div className="row-inline">
        <span>Owner: <strong>{r.owner ? `${r.owner.name}${r.owner.staff_role ? ` (${r.owner.staff_role})` : ""}` : "nobody yet"}</strong></span>
        {r.unacknowledged && <span className="chip amber">Not acknowledged</span>}
        {r.owner?.id === me.id && r.unacknowledged && (
          <button className="primary" disabled={busy}
                  onClick={() => act(`${base}/acknowledge`, { version: r.version })}>Got it</button>
        )}
        {r.owner?.id !== me.id && !takingFromSomeoneElse && (
          <button disabled={busy} onClick={() => assign(me.id)}>Take it</button>
        )}
      </div>
      <div className="row-inline">
        <select value={ownerId} onChange={(e) => setOwnerId(e.target.value ? Number(e.target.value) : "")}>
          <option value="">{r.owner ? "Reassign to…" : "Assign to…"}</option>
          {staff.filter((s) => s.id !== r.owner?.id).map((s) => (
            <option key={s.id} value={s.id}>{s.name}{s.id === me.id ? " (me)" : ""}</option>
          ))}
        </select>
        {takingFromSomeoneElse && (
          <input placeholder={`Why move it from ${r.owner!.name}? (required)`} value={reason}
                 onChange={(e) => setReason(e.target.value)} className="grow" />
        )}
        <button disabled={busy || ownerId === ""} onClick={() => ownerId !== "" && assign(ownerId)}>
          {r.owner ? "Reassign" : "Assign"}
        </button>
      </div>
      <div className="row-inline">
        <span>Due:</span>
        <input type="datetime-local" value={due} onChange={(e) => setDue(e.target.value)} />
        <button disabled={busy || due === toLocalInput(r.due_at)}
                onClick={() => act(`${base}/due`, { due_at: due ? new Date(due).toISOString() : null, version: r.version })}>
          Save due date
        </button>
        {r.due_at && <span className={r.overdue ? "error small" : "muted small"}>{formatTime(r.due_at)}</span>}
      </div>
    </div>
  );
}

function Conversation({ r, me, staff, busy, act }: Omit<Part, "base"> & { me: User; staff: Person[] }) {
  return (
    <div className="stack">
      <h3>Conversation</h3>
      {r.messages.map((m) => (
        <div key={m.id} className={`msg ${m.kind}`}>
          <div className="small muted">
            {m.kind === "note" ? "Internal note · never shown to the client · " : ""}
            {m.author.name} · {formatTime(m.created_at)}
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
    return <button className="link small" onClick={() => setSplitting(true)}>This is a new question: split into a new request</button>;
  }
  return (
    <div className="triage">
      {m.needs_triage && !splitting && (
        <>
          <span className="small"><strong>What is this message?</strong></span>
          <button disabled={busy} onClick={() => act(path, { decision: "no_action" })}>No action needed</button>
          <button disabled={busy} onClick={() => act(path, { decision: "same_request" })}>
            {r.status === "closed" ? "Reopen this request" : "Part of this request"}
          </button>
          <button disabled={busy} onClick={() => setSplitting(true)}>New request…</button>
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

function Tasks({ r, staff, busy, act, base }: Part & { staff: Person[] }) {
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
      <h3>Still to do before this is finished</h3>
      {r.tasks.length === 0 && <p className="muted small">No tasks. Add one if something is still needed (a document, a check, a call).</p>}
      {r.tasks.map((t) => (
        <div key={t.id} className={`task ${t.status}`}>
          <span className="grow">
            {t.description}
            <span className="muted small"> · waiting on {t.waiting_on === "client" ? "the client" : t.assignee ? t.assignee.name : "us"}</span>
            {t.status === "cancelled" && <span className="muted small"> · cancelled: {t.cancel_reason}</span>}
          </span>
          {t.status === "open" && cancelling !== t.id && (
            <>
              <button disabled={busy} onClick={() => act(`${base}/tasks/${t.id}`, { status: "done" }, "PATCH")}>Done</button>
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
      <div className="row-inline">
        <input placeholder="e.g. Signed form from Elena" value={description} onChange={(e) => setDescription(e.target.value)} className="grow" />
        <select value={waitingOn} onChange={(e) => setWaitingOn(e.target.value as "us" | "client")}>
          <option value="us">Waiting on us</option>
          <option value="client">Waiting on the client</option>
        </select>
        {waitingOn === "us" && (
          <select value={assignee} onChange={(e) => setAssignee(e.target.value ? Number(e.target.value) : "")}>
            <option value="">Anyone (owner)</option>
            {staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        )}
        <button disabled={busy || !description.trim()} onClick={add}>Add task</button>
      </div>
    </div>
  );
}

function Composer({ busy, act, base }: { busy: boolean; act: Act; base: string }) {
  const [kind, setKind] = useState<"reply" | "note">("reply");
  const [body, setBody] = useState("");
  return (
    <div className={`card stack composer ${kind}`}>
      <div className="row-inline">
        <label className="radio"><input type="radio" checked={kind === "reply"} onChange={() => setKind("reply")} /> Reply to client</label>
        <label className="radio"><input type="radio" checked={kind === "note"} onChange={() => setKind("note")} /> Internal note (staff only)</label>
      </div>
      <textarea rows={3} value={body} onChange={(e) => setBody(e.target.value)}
                placeholder={kind === "reply" ? "The client will see this." : "Only Harbour staff will see this."} />
      <div>
        <button className="primary" disabled={busy || !body.trim()}
                onClick={async () => { if (await act(`${base}/messages`, { kind, body })) setBody(""); }}>
          {kind === "reply" ? "Send reply" : "Add note"}
        </button>
      </div>
    </div>
  );
}

function CloseBox({ r, busy, act, base }: Part) {
  const [outcome, setOutcome] = useState("");
  const blockers = [
    r.open_tasks > 0 && `${r.open_tasks} task${r.open_tasks > 1 ? "s" : ""} still open`,
    r.messages.some((m) => m.needs_triage) && "a client message still needs sorting",
  ].filter(Boolean) as string[];
  return (
    <div className="card stack">
      <h3>Close this request</h3>
      {blockers.length > 0
        ? <p className="muted small">Can't close yet: {blockers.join(", ")}.</p>
        : <p className="muted small">Write what was achieved, not just that you replied.</p>}
      <textarea rows={2} value={outcome} onChange={(e) => setOutcome(e.target.value)} placeholder="e.g. Signed form received and sent to the provider" />
      <div>
        <button disabled={busy || !outcome.trim() || blockers.length > 0}
                onClick={() => act(`${base}/close`, { outcome, version: r.version })}>Close with this outcome</button>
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
  replied: () => "replied to the client",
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
