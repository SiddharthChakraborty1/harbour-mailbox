import { useEffect, useState } from "react";
import { api, ApiError, formatTime } from "../api";
import type { ClientRequest, ClientRequestDetail } from "../types";

export default function ClientApp() {
  const [requests, setRequests] = useState<ClientRequest[]>([]);
  const [selected, setSelected] = useState<number | "new" | null>(null);

  const refresh = () => api<ClientRequest[]>("/client/requests").then(setRequests);
  useEffect(() => { refresh(); }, []);

  return (
    <div className={selected !== null ? "client-app has-selection" : "client-app"}>
      <section className="list">
        <button className="primary" onClick={() => setSelected("new")}>New request</button>
        {requests.length === 0 && <div className="empty small-empty"><p className="muted">You haven't sent us anything yet.</p></div>}
        {requests.map((r) => (
          <button key={r.id} className={selected === r.id ? "row selected" : "row"} onClick={() => setSelected(r.id)}>
            <strong>{r.subject}</strong>
            <div className="small">{r.status_label}</div>
            <div className="muted small">Last update {formatTime(r.last_activity_at)}</div>
          </button>
        ))}
      </section>
      <main className="detail">
        {selected !== null && <button className="link back-link" onClick={() => setSelected(null)}>← Back to my requests</button>}
        {selected === "new" && <NewRequest onCreated={(id) => { refresh(); setSelected(id); }} />}
        {typeof selected === "number" && <ClientDetail key={selected} id={selected} onChanged={refresh} />}
        {selected === null && (
          <div className="empty">
            <div className="empty-icon">✉</div>
            {requests.length > 0 ? (
              <>
                <h3>Select a request</h3>
                <p className="muted">
                  You have {requests.filter((r) => r.status === "open").length} open request
                  {requests.filter((r) => r.status === "open").length === 1 ? "" : "s"} with us.
                  Click one on the left to read it, or ask us something new.
                </p>
              </>
            ) : (
              <>
                <h3>Nothing here yet</h3>
                <p className="muted">When you send us a question or documents, you'll see the conversation here.</p>
              </>
            )}
            <div className="row-inline centre-row"><button className="primary" onClick={() => setSelected("new")}>New request</button></div>
          </div>
        )}
      </main>
    </div>
  );
}

function NewRequest({ onCreated }: { onCreated: (id: number) => void }) {
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [error, setError] = useState("");
  async function send() {
    try {
      const r = await api<ClientRequestDetail>("/client/requests", { body: { subject, body } });
      onCreated(r.id);
    } catch (e) {
      setError((e as ApiError).message);
    }
  }
  return (
    <div className="card stack">
      <h2>New request</h2>
      <label>What is it about?<input value={subject} onChange={(e) => setSubject(e.target.value)} /></label>
      <label>Your message<textarea rows={5} value={body} onChange={(e) => setBody(e.target.value)} /></label>
      {error && <p className="error">{error}</p>}
      <div><button className="primary" disabled={!subject.trim() || !body.trim()} onClick={send}>Send</button></div>
    </div>
  );
}

function ClientDetail({ id, onChanged }: { id: number; onChanged: () => void }) {
  const [r, setR] = useState<ClientRequestDetail | null>(null);
  const [body, setBody] = useState("");
  const [error, setError] = useState("");
  useEffect(() => { api<ClientRequestDetail>(`/client/requests/${id}`).then(setR); }, [id]);

  async function send() {
    try {
      setR(await api<ClientRequestDetail>(`/client/requests/${id}/messages`, { body: { body } }));
      setBody("");
      onChanged();
    } catch (e) {
      setError((e as ApiError).message);
    }
  }

  if (!r) return <p className="muted">Loading…</p>;
  return (
    <div className="stack">
      <h2>{r.subject}</h2>
      <div className="status-line">
        <strong>{r.status_label}</strong>
        {r.due_at && <span> · we aim to get back to you by {formatTime(r.due_at)}</span>}
      </div>
      {r.messages.map((m) => (
        <div key={m.id} className={m.from_harbour ? "msg theirs" : "msg mine"}>
          <div className="small muted">{m.author_name} · {formatTime(m.created_at)}</div>
          <div className="body">{m.body}</div>
        </div>
      ))}
      <div className="card stack">
        {r.status === "closed" && <p className="muted small">This request is closed. If you write here, the team will decide whether it's part of this or something new.</p>}
        <textarea rows={3} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Write a message to Harbour" />
        {error && <p className="error">{error}</p>}
        <div><button className="primary" disabled={!body.trim()} onClick={send}>Send</button></div>
      </div>
    </div>
  );
}
