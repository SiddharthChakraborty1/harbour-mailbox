import { useEffect, useState } from "react";
import { api } from "./api";
import type { User } from "./types";
import { Spinner } from "./loading";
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

  const [loggingOut, setLoggingOut] = useState(false);
  const [error, setError] = useState("");
  async function logout() {
    setLoggingOut(true);
    setError("");
    try {
      await api("/auth/logout", { method: "POST" });
      setUser(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoggingOut(false);
    }
  }

  if (checking) return <p className="centre muted"><Spinner>Checking session…</Spinner></p>;
  if (!user) return <Login onLogin={setUser} />;

  return (
    <div className="app">
      <header className="topbar">
        <strong>Harbour Mailbox</strong>
        <span className="muted">{user.role === "staff" ? "Staff" : "Client portal"}</span>
        <span className="spacer" />
        <span>{user.name}</span>
        {error && <span role="alert">{error}</span>}
        <button className="link" disabled={loggingOut} onClick={logout}>{loggingOut ? <Spinner>Logging out…</Spinner> : "Log out"}</button>
      </header>
      {user.role === "staff" ? <StaffApp me={user} /> : <ClientApp />}
    </div>
  );
}
