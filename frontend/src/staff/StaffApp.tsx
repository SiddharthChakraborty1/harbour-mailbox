import { useCallback, useEffect, useState } from "react";
import { api, formatTime } from "../api";
import type { Counts, Person, RequestSummary, User } from "../types";
import RequestDetail from "./RequestDetail";
import { nextStep } from "./nextStep";

type View = "triage" | "mine" | "all" | "closed";
const VIEWS: { key: View; label: string; hint: string }[] = [
  { key: "triage", label: "New & unsorted", hint: "Requests nobody owns yet, and client messages nobody has looked at." },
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
        {requests.length === 0 && <p className="muted">Nothing here.</p>}
        {requests.map((r) => (
          <button key={r.id} className={selected === r.id ? "row selected" : "row"} onClick={() => setSelected(r.id)}>
            <div className="row-top">
              <strong>{r.subject}</strong>
              <span className="muted small">#{r.id}</span>
            </div>
            <div className="small">{r.client.name} · {r.owner ? r.owner.name : <em>no owner</em>}</div>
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
          : <p className="muted centre">Choose a request on the left.</p>}
      </main>
    </div>
  );
}
