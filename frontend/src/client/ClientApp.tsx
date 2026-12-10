import { useEffect, useState } from "react";
import { api, ApiError, formatTime, isWide, shortTime } from "../api";
import { LoadError, Spinner, useResource } from "../loading";
import Avatar from "../Avatar";
import type { ClientRequest, ClientRequestDetail } from "../types";

export default function ClientApp() {
  const list = useResource<ClientRequest[]>("/client/requests");
  const requests = list.data ?? [];
  const [selected, setSelected] = useState<number | "new" | null>(null);

  useEffect(() => {
    const first = list.data?.[0];
    if (first && isWide()) setSelected((cur) => cur ?? first.id);
  }, [list.data]);
  const current = requests.find((r) => r.id === selected);
  return (
    <div className={selected !== null ? "client-app has-selection" : "client-app"}>
      <section className="list inbox">
        <div className="inbox-header row-inline">
          <h2 className="grow">My requests</h2>
          <button className="primary" onClick={() => setSelected("new")}>New request</button>
        </div>
        {list.pending && <Spinner>Loading requests…</Spinner>}
        {list.error && <LoadError message={list.error} retry={list.retry} />}
        {list.data?.length === 0 && <div className="empty small-empty"><p className="muted">You haven't sent us anything yet.</p></div>}
        {requests.map((r) => (
          <button key={r.id} className={`inbox-row${selected === r.id ? " selected" : ""}`} onClick={() => setSelected(r.id)}>
            <div className="inbox-main">
              <div className="inbox-top">
                <span className="from">{r.subject}</span>
                <span className="time" title={formatTime(r.last_activity_at)}>{shortTime(r.last_activity_at)}</span>
              </div>
              <div className="snippet">{r.status_label}</div>
            </div>
          </button>
        ))}
      </section>
      <main className="detail">
        {selected !== null && <button className="link back-link" onClick={() => setSelected(null)}>← Back to my requests</button>}
        {selected === "new" && <NewRequest onCreated={(r) => { list.replace([r, ...requests]); setSelected(r.id); list.retry(); }} />}
        {current && <ClientDetail key={current.id} r={current} onChanged={list.retry} />}
        {selected === null && list.data && (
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

function NewRequest({ onCreated }: { onCreated: (r: ClientRequest) => void }) {
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  async function send() {
    setSending(true);
    setError("");
    try {
      const r = await api<ClientRequestDetail>("/client/requests", { body: { subject, body } });
      onCreated(r);
    } catch (e) {
      setError((e as ApiError).message);
    } finally {
      setSending(false);
    }
  }
  return (
    <div className="card stack">
      <h2>New request</h2>
      <label>What is it about?<input value={subject} onChange={(e) => setSubject(e.target.value)} /></label>
      <label>Your message<textarea rows={5} value={body} onChange={(e) => setBody(e.target.value)} /></label>
      {error && <p className="error">{error}</p>}
      <div><button className="primary" disabled={sending || !subject.trim() || !body.trim()} onClick={send}>{sending ? <Spinner>Sending…</Spinner> : "Send"}</button></div>
    </div>
  );
}

function ClientDetail({ r, onChanged }: { r: ClientRequest; onChanged: () => void }) {
  const path = `/client/requests/${r.id}`;
  const conversation = useResource<ClientRequestDetail>(path);
  return (
    <div className="stack">
      <h2>{r.subject}</h2>
      <div className="status-line">
        <strong>{r.status_label}</strong>
        {r.due_at && <span> · we aim to get back to you by {formatTime(r.due_at)}</span>}
      </div>
      <h3>Conversation with Harbour</h3>
      {conversation.pending && <Spinner>Loading conversation…</Spinner>}
      {conversation.error && <LoadError message={conversation.error} retry={conversation.retry} />}
      {conversation.data && <ClientConversation r={conversation.data} onSent={(next) => { conversation.replace(next); onChanged(); }} />}
    </div>
  );
}

function ClientConversation({ r, onSent }: { r: ClientRequestDetail; onSent: (r: ClientRequestDetail) => void }) {
  const [body, setBody] = useState("");
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  async function send() {
    setSending(true);
    setError("");
    try {
      onSent(await api<ClientRequestDetail>(`/client/requests/${r.id}/messages`, { body: { body } }));
      setBody("");
    } catch (e) {
      setError((e as ApiError).message);
    } finally {
      setSending(false);
    }
  }
  return (
    <div className="stack">
      <section className="stack conversation-panel">
      {r.messages.map((m) => (
        <div key={m.id} className={m.from_harbour ? "msg theirs" : "msg mine"}>
          <div className="msg-head">
            <Avatar name={m.author_name === "You" ? "You" : m.author_name} size={28} />
            <span className="msg-from">{m.author_name}</span>
            {m.from_harbour && <span className="muted small">Harbour</span>}
            <span className="muted small msg-time">{formatTime(m.created_at)}</span>
          </div>
          <div className="body">{m.body}</div>
        </div>
      ))}
      </section>
      <div className="card stack">
        {r.status === "closed" && <p className="muted small">This request is closed. If you write here, the team will decide whether it's part of this or something new.</p>}
        <textarea rows={3} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Write a message to Harbour" />
        {error && <p className="error">{error}</p>}
        <div><button className="primary" disabled={sending || !body.trim()} onClick={send}>{sending ? <Spinner>Sending…</Spinner> : "Send"}</button></div>
      </div>
    </div>
  );
}
