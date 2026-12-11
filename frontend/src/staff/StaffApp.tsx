import { useEffect, useState } from "react";
import { formatTime, shortTime } from "../api";
import { LoadError, Spinner, useResource } from "../loading";
import Avatar from "../Avatar";
import type { Counts, Person, RequestSummary, User } from "../types";
import RequestDetail from "./RequestDetail";
import TriageLabel from "./OpeningLabel";
import { nextStep } from "./nextStep";

type View = "triage" | "mine" | "all" | "closed";

const EMPTY: Record<View, string> = {
  triage: "Nothing new to sort. Every request has an owner.",
  mine: "Nothing needs you right now.",
  all: "No open requests.",
  closed: "Nothing has been closed yet.",
};

const VIEWS: { key: View; label: string; icon: string; hint: string }[] = [
  { key: "triage", label: "New & unsorted", icon: "📥", hint: "No owner yet, or a client message nobody has sorted" },
  { key: "mine", label: "My work", icon: "👤", hint: "Requests you own, and tasks colleagues gave you" },
  { key: "all", label: "All open", icon: "📂", hint: "Everything the team has open, earliest due first" },
  { key: "closed", label: "Closed", icon: "✓", hint: "Finished requests and what was achieved" },
];

export default function StaffApp({ me }: { me: User }) {
  // Start where the work is: "My work" if anything is there, else the unsorted pile.
  const [view, setView] = useState<View | null>(null);
  const [revision, setRevision] = useState(0);
  const refresh = () => setRevision((n) => n + 1);
  useEffect(() => {
    const timer = setInterval(refresh, 30_000);
    return () => clearInterval(timer);
  }, []);
  const countsRead = useResource<Counts>("/staff/requests/counts", true, revision);
  const counts = countsRead.data;
  useEffect(() => {
    if (counts) setView((v) => v ?? (counts.mine > 0 ? "mine" : "triage"));
  }, [counts]);
  const list = useResource<RequestSummary[]>(view && `/staff/requests?view=${view}`, true, revision);
  const directory = useResource<Person[]>("/staff/users");
  const [selected, setSelected] = useState<number | null>(null);
  function changeView(v: View) {
    // Clicking the folder you're already in refreshes it, like an inbox.
    if (v === view) { refresh(); return; }
    setView(v);
    setSelected(null);
  }

  const current = VIEWS.find((v) => v.key === view);

  return (
    <div className={selected ? "staff-app has-selection" : "staff-app"}>
      <nav className="sidebar">
        {VIEWS.map((v) => (
          <button key={v.key} title={v.hint} className={view === v.key ? "nav active" : "nav"} onClick={() => changeView(v.key)}>
            <span className="nav-label"><span className="nav-icon">{v.icon}</span>{v.label}</span>
            {counts && v.key !== "closed" && counts[v.key] > 0 && <span className="count">{counts[v.key]}</span>}
          </button>
        ))}
      </nav>

      <section className="list inbox">
        {current && (
          <div className="inbox-header">
            <h2>{current.label}</h2>
            <span className="muted small">{current.hint}</span>
          </div>
        )}
        {((list.pending && !list.data) || (countsRead.pending && !countsRead.data) || (directory.pending && !directory.data)) && <Spinner>Loading inbox…</Spinner>}
        {countsRead.error && <LoadError message={countsRead.error} retry={countsRead.retry} />}
        {directory.error && <LoadError message={directory.error} retry={directory.retry} />}
        {list.error && <LoadError message={list.error} retry={list.retry} />}
        {view && list.data?.length === 0 && (
          <div className="empty small-empty"><div className="empty-icon">✓</div><p className="muted">{EMPTY[view]}</p></div>
        )}
        {list.data?.map((r) => {
          const step = nextStep(r, me.id);
          const needsAttention = r.status === "open" && (r.needs_triage || r.awaiting_reply || r.overdue)
            || (r.status === "closed" && r.needs_triage);
          return (
            <button key={r.id} onClick={() => setSelected(r.id)}
                    className={`inbox-row${selected === r.id ? " selected" : ""}${needsAttention ? " unread" : ""}`}>
              <Avatar name={r.client.name} />
              <div className="inbox-main">
                <div className="inbox-top">
                  <span className="from">{r.client.name}</span>
                  <span className="time" title={formatTime(r.last_activity_at)}>{shortTime(r.last_activity_at)}</span>
                </div>
                <div className="subject">{r.subject}</div>
                {r.preview && <div className="snippet">{r.preview}</div>}
                <TriageLabel value={r.triage_label} />
                <div className="chips">
                  <span className={`chip ${step.tone}`}>{step.title}</span>
                  <span className="muted small">{r.owner ? `→ ${r.owner.name.split(" ")[0]}` : "no owner"}</span>
                </div>
              </div>
            </button>
          );
        })}
      </section>

      <main className="detail">
        {selected && <button className="link back-link" onClick={() => setSelected(null)}>← Back to {current?.label ?? "list"}</button>}
        {selected
          ? <RequestDetail key={selected} id={selected} me={me} staff={directory.data ?? []}
                           onChanged={refresh} onOpen={setSelected}
                           onBack={() => changeView("mine")} />
          : (
            <div className="empty">
              <div className="empty-icon">✉</div>
              <h3>Select a request</h3>
              <p className="muted">Click one in the list to read it and see what to do next.</p>
              {counts && (
                <div className="row-inline centre-row">
                  <button onClick={() => changeView("triage")}>{counts.triage} new & unsorted</button>
                  <button onClick={() => changeView("mine")}>{counts.mine} in my work</button>
                  <button onClick={() => changeView("all")}>{counts.all} open in total</button>
                </div>
              )}
            </div>
          )}
      </main>
    </div>
  );
}
