import { useEffect, useState } from "react";
import { api } from "./api";
import type { User } from "./types";
import Login from "./Login";
import StaffApp from "./staff/StaffApp";
import ClientApp from "./client/ClientApp";

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    api<User>("/auth/me")
      .then(setUser)
      .catch(() => setUser(null))
      .finally(() => setChecking(false));
  }, []);

  async function logout() {
    await api("/auth/logout", { method: "POST" });
    setUser(null);
  }

  if (checking) return <p className="centre muted">Loading…</p>;
  if (!user) return <Login onLogin={setUser} />;

  return (
    <div className="app">
      <header className="topbar">
        <strong>Harbour Mailbox</strong>
        <span className="muted">{user.role === "staff" ? "Staff" : "Client portal"}</span>
        <span className="spacer" />
        <span>{user.name}</span>
        <button className="link" onClick={logout}>Log out</button>
      </header>
      {user.role === "staff" ? <StaffApp me={user} /> : <ClientApp />}
    </div>
  );
}
