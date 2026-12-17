"use client";

import { useState } from "react";
import { PinInput } from "./pin-input";

export function ChangePinForm() {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [changed, setChanged] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    if (data.get("next") !== data.get("confirm")) {
      setMessage("The new PINs don’t match.");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      const result = await fetch("/api/auth/change-pin", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ current: data.get("current"), next: data.get("next") }),
      });
      if (result.ok) setChanged(true);
      else setMessage((await result.json().catch(() => null))?.error || "Could not update your PIN.");
    } catch {
      setMessage("Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return <section className="card pin-form">
    {changed ? <>
      <p role="status">Your PIN has changed. Sign in again with your new PIN.</p>
      <a className="button button-primary" href="/">Sign in</a>
    </> : (
      <form onSubmit={submit}>
        {message && <p className="alert alert-error" role="alert">{message}</p>}
        {([["current", "Current PIN"], ["next", "New PIN"], ["confirm", "Confirm new PIN"]] as const).map(([name, label]) =>
          <label className="field" key={name}>
            <span>{label}</span>
            <PinInput name={name} autoComplete={name === "current" ? "current-password" : "new-password"} disabled={busy} />
          </label>
        )}
        <button className="button button-primary button-full" disabled={busy}>{busy ? "Saving…" : "Change PIN"}</button>
      </form>
    )}
  </section>;
}
