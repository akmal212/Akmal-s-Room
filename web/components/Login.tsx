"use client";
/* eslint-disable @next/next/no-img-element */
import { useState } from "react";
import { Field } from "./ui";
import { login } from "@/lib/session";

export default function Login({ room, logo, onBack }: { room: string; logo: string; onBack?: () => void }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    setError("");
    const message = await login(username.trim(), password);
    setError(message);
    setBusy(false);
  };

  return (
    <main className="app login enter">
      <img className="logo big" src={logo} alt="" />
      <h1>{room}</h1>
      <form className="card" onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <Field label="Username"><input name="username" autoComplete="username" autoCapitalize="off" spellCheck={false} required value={username} onChange={(e) => setUsername(e.target.value)} /></Field>
        <Field label="Password"><input name="password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
        {error && <div className="note" role="alert">{error}</div>}
        <button type="submit" className="btn p w" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
      </form>
      {onBack && <button type="button" className="btn w" onClick={onBack}>Back</button>}
    </main>
  );
}
