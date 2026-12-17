"use client";

import { useState } from "react";
import { PinInput } from "./pin-input";

export function InitialPin({ accountId, label, pinSet, canAssign, initialAssigned = false }: {
  accountId: string;
  label: string;
  pinSet: boolean;
  canAssign: boolean;
  initialAssigned?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [issuedPin, setIssuedPin] = useState("");
  const hasActivePin = pinSet && !issuedPin;
  const hasInitialPin = !!issuedPin || initialAssigned;
  const action = hasActivePin ? "Reset PIN" : "Set initial PIN";

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError("");
    setBusy(true);
    try {
      const response = await fetch("/api/admin/activation", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ accountId, pin }),
      });
      if (response.ok) {
        setOpen(false);
        setIssuedPin(pin);
        setPin("");
      } else {
        const result = await response.json().catch(() => null);
        setError(result?.error || "Could not assign the initial PIN.");
      }
    } catch {
      setError("Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={hasInitialPin && !hasActivePin ? "initial-pin initial-pin-assigned" : "initial-pin"}>
      <span className="badge" role="status">{hasActivePin ? "PIN set" : hasInitialPin ? "Initial PIN assigned" : "PIN setup pending"}</span>
      {issuedPin && <p className="activation-code" role="status">Temporary PIN <strong>{issuedPin}</strong></p>}
      {canAssign && (
        <button type="button" className="button button-ghost activation-action" onClick={() => { setError(""); setOpen(true); }}>
          {action}
        </button>
      )}
      {open && (
        <div className="modal-backdrop">
          <form className="card modal-card" onSubmit={save} role="dialog" aria-modal="true" aria-label={`${action} for ${label}`}>
            <h2>{action}</h2>
            <p>Choose a temporary PIN for {label} and share it privately. It expires in 24 hours.</p>
            {hasActivePin && <p className="alert">Resetting the PIN signs this person out. They’ll choose a new PIN at their next sign-in.</p>}
            {error && <p className="alert alert-error" role="alert">{error}</p>}
            <label className="field">
              <span>Temporary 4-digit PIN</span>
              <PinInput name="temporaryPin" autoComplete="off" value={pin} onChange={setPin} disabled={busy} />
            </label>
            <div className="form-grid">
              <button className="button button-ghost" type="button" disabled={busy} onClick={() => { setOpen(false); setPin(""); }}>Cancel</button>
              <button className="button button-primary" disabled={busy}>{busy ? "Saving…" : "Assign PIN"}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
