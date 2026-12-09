import { useCallback, useEffect, useState } from "react";
import { api, formatTime } from "../api";
import type { Counts, Person, RequestSummary, User } from "../types";
import RequestDetail from "./RequestDetail";
import { nextStep } from "./nextStep";

type View = "triage" | "mine" | "all" | "closed";
const EMPTY: Record<View, string> = {
  triage: "Nothing new to sort. Every request has an owner.",
  mine: "Nothing needs you right now.",
  all: "No open requests.",
  closed: "Nothing has been closed yet.",
};

const VIEWS: { key: View; label: string; hint: string }[] = [
  { key: "triage", label: "New & unsorted", hint: "Requests with no owner yet, and client messages nobody has sorted." },
  { key: "mine", label: "My work", hint: "Requests you own, and tasks colleagues have given you. Most urgent first." },
  { key: "all", label: "All open", hint: "Everything the team has open. Earliest promised date first." },
  { key: "closed", label: "Closed", hint: "Finished requests and what was achieved." },
];

export default function StaffApp({ me }: { me: User }) {
  const [view, setView] = useState<View>("triage");
  const [requests, setRequests] = useState<RequestSummary[]>([]);
  const [counts, setCounts] = useState<Counts | null>(null);
  const [staff, setStaff] = useState<Person[]>([]);
  const [selected, setSelected] = useState<number | null>(null);

  const refresh = useCallback(() => {
    api<RequestSummary[]>(`/staff/requests?view=${view}`).then(setRequests);
    api<Counts>("/staff/requests/counts").then(setCounts);
  }, [view]);

  useEffect(() => {
    refresh();
    const timer = setInterval(refresh, 30_000); // pick up colleagues' changes
    return () => clearInterval(timer);
  }, [refresh]);

  useEffect(() => {
    api<Person[]>("/staff/users").then(setStaff);
  }, []);

  return (
    <div className={selected ? "staff-app has-selection" : "staff-app"}>
      <nav className="sidebar">
        {VIEWS.map((v) => (
          <button key={v.key} title={v.hint} className={view === v.key ? "nav active" : "nav"}
                  onClick={() => { setView(v.key); setSelected(null); }}>
            {v.label}
            {counts && v.key !== "closed" && <span className="count">{counts[v.key]}</span>}
          </button>
        ))}
      </nav>

      <section className="list">
        <p className="view-hint">{VIEWS.find((v) => v.key === view)?.hint}</p>
        {requests.length === 0 && <div className="empty small-empty"><div className="empty-icon">✓</div><p className="muted">{EMPTY[view]}</p></div>}
        {requests.map((r) => (
          <button key={r.id} className={selected === r.id ? "row selected" : "row"} onClick={() => setSelected(r.id)}>
            <div className="row-top">
              <strong>{r.subject}</strong>
              <span className="muted small">#{r.id}</span>
            </div>
            <div className="small">{r.client.name} · Owner: {r.owner ? r.owner.name : <em>none</em>}</div>
            <div className="chips">
              <span className={`chip ${nextStep(r, me.id).tone}`}>{nextStep(r, me.id).title}</span>
              {r.due_at && r.status === "open" && <span className="muted small">due {formatTime(r.due_at)}</span>}
            </div>
            {r.preview && <div className="preview">{r.preview}</div>}
          </button>
        ))}
      </section>

      <main className="detail">
        {selected && <button className="link back-link" onClick={() => setSelected(null)}>← Back to list</button>}
        {selected
          ? <RequestDetail key={selected} id={selected} me={me} staff={staff}
                           onChanged={refresh} onOpen={setSelected}
                           onBack={() => { setView("mine"); setSelected(null); }} />
          : (
            <div className="empty">
              <div className="empty-icon">✉</div>
              <h3>Select a request</h3>
              <p className="muted">Click one in the list to see the conversation and what to do next.</p>
              {counts && (counts.triage > 0 || counts.mine > 0) && (
                <div className="row-inline centre-row">
                  {counts.triage > 0 && <button onClick={() => setView("triage")}>{counts.triage} new & unsorted</button>}
                  {counts.mine > 0 && <button onClick={() => setView("mine")}>{counts.mine} in my work</button>}
                </div>
              )}
            </div>
          )}
      </main>
    </div>
  );
}
