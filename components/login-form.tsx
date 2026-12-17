"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowRight, LoaderCircle } from "lucide-react";
import { PinInput } from "./pin-input";

function nationalDigits(value: string) {
  const digits = value.replace(/\D/g, "");
  return digits.length === 12 && digits.startsWith("91") ? digits.slice(2) : digits.slice(0, 10);
}

export function LoginForm() {
  const [staff, setStaff] = useState(false);
  const [staffRole, setStaffRole] = useState<"admin" | "super_admin" | null>(null);
  const [workspace, setWorkspace] = useState<"staff" | "leader">("staff");
  const [initialPin, setInitialPin] = useState<string | null>(null);
  const [phone, setPhone] = useState("");
  const [pin, setPin] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [checkedPhone, setCheckedPhone] = useState("");
  const pinField = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (phone.length !== 10) return;
    const lookup = new AbortController();
    void fetch("/api/auth/credentials", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "identify", phone: `+91${phone}` }),
      signal: lookup.signal,
    }).then(async response => {
      if (!response.ok) return;
      const result = await response.json();
      if (!lookup.signal.aborted && result.pinRequired) {
        setStaff(true);
        if (result.staffRole === "admin" || result.staffRole === "super_admin") setStaffRole(result.staffRole);
      }
    }).catch(() => {
      // Submitting the form retries the lookup and displays any connection error.
    }).finally(() => {
      if (!lookup.signal.aborted) setCheckedPhone(phone);
    });
    return () => lookup.abort();
  }, [phone]);

  useEffect(() => {
    if (staff && !staffRole && !busy) pinField.current?.focus();
  }, [staff, staffRole, busy]);

  function resetSetup() {
    setInitialPin(null);
    setError("");
    setNotice("");
    setPin("");
    setConfirmation("");
  }
  const setup = initialPin !== null;
  const checkingNumber = !staff && phone.length === 10 && checkedPhone !== phone;

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || checkingNumber) return;
    setError("");
    setNotice("");
    const fields = new FormData(event.currentTarget);
    const enteredPhone = nationalDigits(String(fields.get("username") || ""));
    const enteredPin = String(fields.get("password") || "");
    if (enteredPhone.length !== 10) {
      setError("Enter a 10-digit mobile number.");
      return;
    }
    if (setup && enteredPin !== fields.get("confirmPin")) {
      setError("The PINs don’t match.");
      return;
    }
    setBusy(true);
    try {
      const response = await fetch("/api/auth/credentials", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          action: !staff ? "member" : setup ? "activate" : "login",
          phone: `+91${enteredPhone}`,
          ...(staff ? { secret: enteredPin } : {}),
          ...(staffRole ? { workspace } : {}),
          ...(setup ? { code: initialPin } : {}),
        }),
      });
      if (!response.ok) {
        const result = await response.json().catch(() => null);
        setError(result?.error || "Sign-in is temporarily unavailable.");
        return;
      }
      const result = await response.json();
      if (!staff) {
        if (result.pinRequired) {
          setPhone(enteredPhone);
          setStaff(true);
          if (result.staffRole === "admin" || result.staffRole === "super_admin") setStaffRole(result.staffRole);
        } else if (result.destination === "/association") window.location.replace("/association");
        return;
      }
      if (result.setupRequired) {
        setInitialPin(enteredPin);
        setPin("");
        setConfirmation("");
        setNotice("Choose your own PIN before continuing.");
        return;
      }
      if (setup && !result.ok) {
        resetSetup();
        setNotice("Your new PIN is set. Sign in with it to continue.");
        return;
      }
      window.location.replace(result.destination === "/leader" || result.destination === "/leader?view=own" ? result.destination : "/admin");
    } catch {
      setError("Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="login-section">
      <h2>{setup ? "First-time setup" : "Sign in"}</h2>
      <p className="lead">
        {setup ? "Choose your own 4-digit PIN to continue." : staff
          ? "Leaders and admins sign in with their mobile number and 4-digit PIN."
          : "Enter your mobile number to continue."}
      </p>
      {error && <p className="alert alert-error" role="alert">{error}</p>}
      {notice && <p className="alert" role="status">{notice}</p>}
      <form onSubmit={submit}>
        <label className="field">
          <span>{staff ? "Registered mobile number" : "Mobile number"}</span>
          <div className="input-wrap">
            <span className="prefix">+91</span>
            <input
              name="username" inputMode="numeric" autoComplete="username" placeholder="00000 00000"
              value={phone} onChange={event => setPhone(nationalDigits(event.target.value))}
              pattern="[0-9]{10}" required readOnly={staff} disabled={busy}
            />
          </div>
        </label>
        {staffRole && !setup && <fieldset className="sign-in-workspace" disabled={busy}>
          <legend>Sign in as</legend>
          <label><input type="radio" name="workspace" checked={workspace === "staff"} onChange={() => setWorkspace("staff")} />
            {staffRole === "super_admin" ? "Super Admin" : "Admin"}</label>
          <label><input type="radio" name="workspace" checked={workspace === "leader"} onChange={() => setWorkspace("leader")} />
            Leader</label>
        </fieldset>}
        {staff && <label className="field">
          <span>{setup ? "Choose a 4-digit PIN" : "4-digit PIN"}</span>
          <PinInput inputRef={pinField} name="password" autoComplete={setup ? "new-password" : "current-password"}
            value={pin} disabled={busy} onChange={setPin} />
        </label>}
        {setup && (
          <label className="field">
            <span>Confirm PIN</span>
            <PinInput name="confirmPin" autoComplete="new-password" disabled={busy} value={confirmation} onChange={setConfirmation} />
          </label>
        )}
        <button className="button button-primary button-full" disabled={busy || checkingNumber}>
          {busy || checkingNumber ? <><LoaderCircle className="spin" size={18} /> {checkingNumber ? "Checking number…" : "Please wait"}</> : <>{setup ? "Set PIN" : "Sign in"} <ArrowRight size={18} /></>}
        </button>
      </form>
      {staff && <button className="button button-ghost button-full setup-toggle" type="button" disabled={busy} onClick={() => {
        resetSetup();
        setPhone("");
        setCheckedPhone("");
        setStaff(false);
        setStaffRole(null);
        setWorkspace("staff");
      }}>Change number</button>}
      {staff && <p className="fineprint">{setup ? "Keep your initial and new PINs private." : "Use your initial PIN if you haven’t set up your account yet."}</p>}
    </section>
  );
}
