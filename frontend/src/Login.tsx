import { useState, type FormEvent } from "react";
import { api, ApiError } from "./api";
import { Spinner } from "./loading";
import type { User } from "./types";

const DEMO_PASSWORD = "harbour-demo";
const DEMO = {
  Staff: [
    ["Priya", "priya@harbour.test", "operations lead"],
    ["Leo", "leo@harbour.test", "adviser"],
    ["Maya", "maya@harbour.test", "service associate"],
    ["Tom", "tom@harbour.test", "adviser"],
  ],
  Clients: [
    ["Elena", "elena@client.test", ""],
    ["Sam", "sam@client.test", ""],
    ["Oliver", "oliver@client.test", "Elena's partner"],
    ["Noor", "noor@client.test", ""],
  ],
};

export default function Login({ onLogin }: { onLogin: (u: User) => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  const [loggingIn, setLoggingIn] = useState(false);

  async function login(e: string, p: string) {
    setLoggingIn(true);
    setError("");
    try {
      onLogin(await api<User>("/auth/login", { body: { email: e, password: p } }));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not reach the server");
    } finally {
      setLoggingIn(false);
    }
  }

  function submit(ev: FormEvent) {
    ev.preventDefault();
    login(email, password);
  }

  return (
    <div className="login">
      <h1>Harbour Mailbox</h1>
      <form onSubmit={submit} className="card stack">
        <label>Email<input value={email} onChange={(e) => setEmail(e.target.value)} autoFocus /></label>
        <label>Password<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} /></label>
        {error && <p className="error">{error}</p>}
        <button className="primary" type="submit" disabled={loggingIn}>{loggingIn ? <Spinner>Logging in…</Spinner> : "Log in"}</button>
      </form>
      <div className="card">
        <p className="muted">Demo accounts (password <code>{DEMO_PASSWORD}</code>). Click one to log in.</p>
        {Object.entries(DEMO).map(([group, people]) => (
          <div key={group} className="demo-group">
            <h3>{group}</h3>
            {people.map(([name, mail, note]) => (
              <button key={mail} className="demo" disabled={loggingIn} onClick={() => login(mail, DEMO_PASSWORD)}>
                {name}{note && <span className="muted"> · {note}</span>}
              </button>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
