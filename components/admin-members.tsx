"use client";

import { useState } from "react";
import type { ManagedAccount } from "./admin-permissions";

export type DirectoryMember = {
  id: string;
  account_id: string | null;
  excel_id: string;
  member_name: string;
  mobile_number: string;
  account_status: string;
  assignment_status: string;
  group_id: string | null;
  leader_id: string | null;
};

export type DirectoryOption = { id: string; label: string; phone?: string; accountId?: string | null; active?: boolean };

export function MemberEditor({ member, groups, leaders, onClose, onSaved }: {
  member: DirectoryMember | null;
  groups: DirectoryOption[];
  leaders: DirectoryOption[];
  onClose: () => void;
  onSaved: (member: DirectoryMember, linkedAccount?: ManagedAccount) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    try {
      const response = await fetch("/api/admin/members", {
        method: member ? "PATCH" : "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(member ? { ...fields, id: member.id } : fields),
      });
      const result = await response.json();
      if (response.ok) {
        const { linkedAccount, ...savedMember } = result;
        onSaved(savedMember, linkedAccount);
      }
      else setError(result.error || "Could not save the member.");
    } catch {
      setError("Could not connect. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return <div className="modal-backdrop">
    <form onSubmit={save} className="card modal-card" role="dialog" aria-modal="true" aria-labelledby="member-editor-title">
      <h2 id="member-editor-title">{member ? "Edit member" : "Add member"}</h2>
      {error && <div className="alert alert-error" role="alert">{error}</div>}
      <div className="form-grid">
        <label className="field"><span>Member number</span><input name="excel_id" defaultValue={member?.excel_id} required /></label>
        <label className="field"><span>Full name</span><input name="member_name" defaultValue={member?.member_name} required /></label>
        <label className="field"><span>Mobile number</span><input name="mobile_number" type="tel" defaultValue={member?.mobile_number} placeholder="+91 00000 00000" required /></label>
        <label className="field"><span>Group</span><select name="group_id" defaultValue={member?.group_id || ""}>
          <option value="">Not assigned</option>{groups.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
        </select></label>
        <label className="field"><span>Leader</span><select name="leader_id" defaultValue={member?.leader_id || ""}>
          <option value="">Not assigned</option>{leaders.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
        </select></label>
        <label className="field"><span>Member status</span><select name="account_status" defaultValue={member?.account_status || "active"}>
          <option value="active">Active</option><option value="inactive">Inactive</option>
        </select></label>
      </div>
      <div className="form-grid">
        <button type="button" className="button button-ghost" onClick={onClose} disabled={busy}>Cancel</button>
        <button className="button button-green" disabled={busy}>{busy ? "Saving…" : "Save member"}</button>
      </div>
    </form>
  </div>;
}
