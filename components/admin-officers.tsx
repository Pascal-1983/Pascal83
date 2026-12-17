"use client";

import { useState } from "react";
import { Save } from "lucide-react";

const offices = { president: "President", secretary: "Secretary", treasurer: "Treasurer" } as const;
type Office = keyof typeof offices;
export type Officer = { office: Office; full_name: string; mobile_number: string | null };

export function AdminOfficers({ initial }: { initial: Officer[] }) {
  return <div className="card officer-form">
    {(Object.keys(offices) as Office[]).map(office =>
      <OfficerForm key={office} office={office} current={initial.find(item => item.office === office)} />,
    )}
  </div>;
}

function OfficerForm({ office, current }: { office: Office; current?: Officer }) {
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const label = offices[office];

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const fields = new FormData(event.currentTarget);
    setSaving(true);
    setMessage("");
    setError("");
    try {
      const response = await fetch("/api/admin/officers", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ officers: [{
          office,
          full_name: fields.get("full_name"),
          mobile_number: fields.get("mobile_number"),
        }] }),
      });
      if (!response.ok) {
        const result = await response.json().catch(() => null);
        setError(result?.error || "Unable to save this contact.");
      } else setMessage(`${label} contact saved.`);
    } catch {
      setError("Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  }

  return <form onSubmit={save}>
    <fieldset disabled={saving}>
      <legend>{label}</legend>
      <div className="form-grid">
        <label className="field"><span>Full name</span>
          <input name="full_name" defaultValue={current?.full_name ?? ""} required maxLength={160} />
        </label>
        <label className="field"><span>Mobile number</span>
          <input name="mobile_number" type="tel" defaultValue={current?.mobile_number ?? ""} placeholder="+91 00000 00000" required />
        </label>
      </div>
      {error && <p className="alert alert-error" role="alert">{error}</p>}
      {message && <p className="alert" role="status">{message}</p>}
      <button className="button button-green" disabled={saving}>
        <Save size={18} aria-hidden="true" /> {saving ? "Saving…" : `Save ${label.toLowerCase()}`}
      </button>
    </fieldset>
  </form>;
}
