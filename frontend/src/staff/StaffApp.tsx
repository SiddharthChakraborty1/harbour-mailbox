import { useCallback, useEffect, useState } from "react";
import { api, formatTime } from "../api";
import type { Counts, Person, RequestSummary, User } from "../types";
import RequestDetail from "./RequestDetail";

type View = "triage" | "mine" | "all" | "closed";
const VIEWS: { key: View; label: string; hint: string }[] = [
  { key: "triage", label: "Needs triage", hint: "No owner yet, or a client message nobody has sorted" },
  { key: "mine", label: "Assigned to me", hint: "Open requests you own" },
  { key: "all", label: "All open", hint: "Every open request, earliest promise first" },
  { key: "closed", label: "Closed", hint: "Finished, with their outcome" },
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
    <div className="staff-app">
      <nav className="sidebar">
        {VIEWS.map((v) => (
          <button key={v.key} title={v.hint} className={view === v.key ? "nav active" : "nav"}
                  onClick={() => setView(v.key)}>
            {v.label}
            {counts && v.key !== "closed" && <span className="count">{counts[v.key]}</span>}
          </button>
        ))}
      </nav>

      <section className="list">
        <p className="muted small">{VIEWS.find((v) => v.key === view)?.hint}</p>
        {requests.length === 0 && <p className="muted">Nothing here.</p>}
        {requests.map((r) => (
          <button key={r.id} className={selected === r.id ? "row selected" : "row"} onClick={() => setSelected(r.id)}>
            <div className="row-top">
              <strong>{r.subject}</strong>
              <span className="muted small">#{r.id}</span>
            </div>
            <div className="small">{r.client.name} · {r.owner ? r.owner.name : <em>no owner</em>}</div>
            <div className="chips">
              <StateChips r={r} />
              {r.due_at && r.status === "open" && <span className="muted small">due {formatTime(r.due_at)}</span>}
            </div>
            {r.preview && <div className="preview">{r.preview}</div>}
          </button>
        ))}
      </section>

      <main className="detail">
        {selected
          ? <RequestDetail key={selected} id={selected} me={me} staff={staff}
                           onChanged={refresh} onOpen={setSelected} />
          : <p className="muted centre">Choose a request on the left.</p>}
      </main>
    </div>
  );
}

export function StateChips({ r }: { r: RequestSummary }) {
  return (
    <>
      {r.status === "closed" && <span className="chip grey">Closed</span>}
      {r.needs_triage && <span className="chip blue">Needs triage</span>}
      {r.overdue && <span className="chip red">Overdue</span>}
      {r.unacknowledged && <span className="chip amber">Not acknowledged</span>}
      {r.waiting_on_client && <span className="chip grey">Waiting on client</span>}
      {r.open_tasks > 0 && !r.waiting_on_client && <span className="chip">{r.open_tasks} open task{r.open_tasks > 1 ? "s" : ""}</span>}
    </>
  );
}
