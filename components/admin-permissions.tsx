"use client";

import { useDeferredValue, useMemo, useState, useTransition } from "react";
import { ChevronDown, Pencil, Phone, Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { InitialPin } from "./initial-pin";
import { MemberEditor, type DirectoryMember, type DirectoryOption } from "./admin-members";
import type { Role } from "@/lib/auth";
import { callHref } from "@/lib/phone";
import { directoryMatcher } from "@/lib/directory-search";
import { DirectorySearch } from "./directory-search";

export type ManagedAccount = {
  id: string;
  display_name: string | null;
  mobile_number: string;
  role: Role;
  account_status: string;
  credential_kind: "pin" | null;
  initialPinAssigned?: boolean;
  alsoLeader?: boolean;
};

type Filter = "all" | "member" | "leader" | "admin" | "unassigned" | "active";
type DirectoryRecord = {
  key: string;
  label: string;
  member: DirectoryMember | null;
  account?: ManagedAccount;
  leaderProfile?: DirectoryOption;
};
const PAGE_SIZE = 30;

export function AdminPermissions({ initial, members, currentRole, filter, groups, leaders, startAdding }: {
  initial: ManagedAccount[];
  members: DirectoryMember[];
  currentRole: Role;
  filter: Filter;
  groups: DirectoryOption[];
  leaders: DirectoryOption[];
  startAdding: boolean;
}) {
  const router = useRouter();
  const [accounts, setAccounts] = useState(initial);
  const [memberRows, setMemberRows] = useState(members);
  const [showAdd, setShowAdd] = useState(false);
  const [openPerson, setOpenPerson] = useState<string | null>(null);
  const [editing, setEditing] = useState<DirectoryMember | null | undefined>(startAdding ? null : undefined);
  const [selected, setSelected] = useState(filter);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const [message, setMessage] = useState("");
  const [saving, startSave] = useTransition();
  const search = useDeferredValue(query.trim());
  const superAdmin = currentRole === "super_admin";
  const editable = (account: ManagedAccount) => account.role !== "super_admin" && (superAdmin || account.role !== "admin");
  const directory = useMemo(() => {
    const byId = new Map(accounts.map(account => [account.id, account]));
    const leaderByAccount = new Map(leaders.filter(leader => leader.accountId).map(leader => [leader.accountId, leader]));
    const linked = new Set(memberRows.flatMap(member => member.account_id ? [member.account_id] : []));
    const records: DirectoryRecord[] = memberRows.map(member => ({
      key: `member-${member.id}`,
      label: member.member_name,
      member,
      account: member.account_id ? byId.get(member.account_id) : undefined,
      leaderProfile: leaderByAccount.get(member.account_id),
    }));
    for (const account of accounts) {
      if (!linked.has(account.id)) records.push({
        key: `account-${account.id}`, label: account.display_name || account.mobile_number, member: null, account,
        leaderProfile: leaderByAccount.get(account.id),
      });
    }
    for (const leader of leaders) {
      if (!leader.accountId || !byId.has(leader.accountId)) records.push({
        key: `leader-${leader.id}`, label: leader.label, member: null, leaderProfile: leader,
      });
    }
    return records.sort((a, b) => a.label.localeCompare(b.label));
  }, [accounts, leaders, memberRows]);
  const groupName = useMemo(() => new Map(groups.map(item => [item.id, item.label])), [groups]);
  const leadersById = useMemo(() => new Map(leaders.map(item => [item.id, item])), [leaders]);
  const groupsByLeader = useMemo(() => {
    const byLeader = new Map<string, Set<string>>();
    for (const member of memberRows) {
      const group = groupName.get(member.group_id ?? "");
      if (!member.leader_id || !group) continue;
      if (!byLeader.has(member.leader_id)) byLeader.set(member.leader_id, new Set());
      byLeader.get(member.leader_id)?.add(group);
    }
    return byLeader;
  }, [groupName, memberRows]);
  const visible = useMemo(() => {
    const matchesSearch = directoryMatcher(search);
    const direct: DirectoryRecord[] = [];
    const byAssignment: DirectoryRecord[] = [];
    for (const record of directory) {
      const { label, account, member, leaderProfile } = record;
      const matchesFilter = selected === "all" ||
        (selected === "member" && Boolean(member || account?.role === "member")) ||
        (selected === "leader" && (account?.role === "leader" || account?.alsoLeader || (leaderProfile && leaderProfile.active !== false))) ||
        (selected === "admin" && (account?.role === "admin" || account?.role === "super_admin")) ||
        (selected === "unassigned" && member?.assignment_status === "unassigned") ||
        (selected === "active" && account?.account_status === "active" && (superAdmin || account.role === "member" || account.role === "leader"));
      if (!matchesFilter) continue;

      const details = [label, account?.display_name, leaderProfile?.label, leaderProfile?.phone,
        member?.mobile_number, account?.mobile_number, member?.excel_id, groupName.get(member?.group_id ?? ""),
        account?.role.replaceAll("_", " "), leaderProfile || account?.alsoLeader ? "Leader" : null,
        ...(groupsByLeader.get(leaderProfile?.id ?? "") ?? [])];
      if (matchesSearch(details)) direct.push(record);
      else {
        const leader = leadersById.get(member?.leader_id ?? "");
        if (matchesSearch([...details, leader?.label, leader?.phone])) byAssignment.push(record);
      }
    }
    const results = [...direct, ...byAssignment];
    if (selected !== "leader") return results;
    const seen = new Set<string>();
    return results.filter(({ account, leaderProfile, key }) => {
      const leaderKey = account?.id ?? leaderProfile?.id ?? key;
      if (seen.has(leaderKey)) return false;
      seen.add(leaderKey);
      return true;
    });
  }, [directory, groupName, groupsByLeader, leadersById, search, selected, superAdmin]);
  const currentPage = Math.min(page, Math.max(0, Math.ceil(visible.length / PAGE_SIZE) - 1));
  const rows = visible.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE);

  function runSave(action: () => Promise<void>) {
    if (saving) return;
    setMessage("");
    startSave(async () => {
      try { await action(); }
      catch { setMessage("Could not connect. Please try again."); }
    });
  }

  async function changeRole(account: ManagedAccount, role: Role) {
    const response = await fetch("/api/admin/accounts", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id: account.id, role }),
    });
    const result = await response.json();
    if (!response.ok) { setMessage(result.error || "Role update failed."); return; }
    const promoted = role !== account.role && (role === "admin" || (role === "leader" && account.role === "member"));
    setAccounts(current => current.map(item => item.id === account.id
      ? { ...item, role, credential_kind: promoted || role === "member" ? null : item.credential_kind,
        initialPinAssigned: role === account.role && item.initialPinAssigned,
        alsoLeader: role === "leader" || (role === "admin" && (item.alsoLeader || account.role === "leader")) } : item));
    setMessage(promoted ? "Role updated. The Super Admin can now assign an initial PIN." : "Role updated.");
    router.refresh();
  }

  async function changeLeaderAccess(account: ManagedAccount, alsoLeader: boolean) {
    const response = await fetch("/api/admin/accounts", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id: account.id, alsoLeader }),
    });
    const result = await response.json();
    if (!response.ok) { setMessage(result.error || "Could not update Leader access."); return; }
    setAccounts(current => current.map(item => item.id === account.id ? { ...item, alsoLeader } : item));
    setMessage(alsoLeader ? "Leader access added." : "Leader access removed.");
    router.refresh();
  }

  async function remove(account: ManagedAccount) {
    if (!confirm(`Remove access for ${account.display_name || account.mobile_number}?`)) return;
    const response = await fetch(`/api/admin/accounts?id=${account.id}`, { method: "DELETE" });
    const result = await response.json();
    if (!response.ok) { setMessage(result.error || "Unable to remove account."); return; }
    setAccounts(current => current.filter(item => item.id !== account.id));
    setMessage("Account access removed.");
  }

  async function changeAccess(account: ManagedAccount) {
    const account_status = account.account_status === "active" ? "inactive" : "active";
    try {
      const response = await fetch("/api/admin/accounts", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id: account.id, account_status }),
      });
      if (!response.ok) {
        setMessage((await response.json().catch(() => null))?.error || "Could not change account access.");
        return;
      }
      setAccounts(previous => previous.map(item => item.id === account.id ? { ...item, account_status } : item));
      setMessage(account_status === "active" ? "Login enabled." : "Login disabled.");
    } catch {
      setMessage("Could not connect. Please try again.");
    }
  }

  async function removeMember(member: DirectoryMember) {
    if (!confirm(`Delete the member record for ${member.member_name}?`)) return;
    try {
      const response = await fetch(`/api/admin/members?id=${member.id}`, { method: "DELETE" });
      if (!response.ok) {
        setMessage("Could not remove the member record.");
        return;
      }
      setMemberRows(previous => previous.filter(item => item.id !== member.id));
      setMessage("Member record removed.");
    } catch {
      setMessage("Could not connect. Please try again.");
    }
  }

  async function add(data: FormData) {
    const response = await fetch("/api/admin/accounts", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(Object.fromEntries(data.entries())),
    });
    const result = await response.json();
    if (!response.ok) { setMessage(result.error || "Unable to add account."); return; }
    setAccounts(current => [...current, { ...result, credential_kind: null }]);
    setShowAdd(false);
    setMessage(result.role === "member" ? "Member account added." : "Account added. Assign an initial PIN before sign-in.");
  }

  return <>
    <section className="card list-card">
      {(saving || message) && <div className="alert" role="status" style={{ margin: 14 }}>{saving ? "Saving changes…" : message}</div>}
      <div className="toolbar">
        <DirectorySearch label="Search people" placeholder="Search name, phone, group or member number" value={query}
          onChange={value => {
            if (!query.trim() && value.trim()) setSelected("all");
            setQuery(value);
            setPage(0);
          }} />
        <div className="directory-add">
          <button className="button button-green" onClick={() => setEditing(null)}><Plus size={17} /> Add member</button>
          <button className="button button-ghost" onClick={() => setShowAdd(true)}>Add account</button>
        </div>
      </div>
      <div className="directory-filters" aria-label="Filter people">
        {([["all", "All"], ["member", "Members"], ["leader", "Leaders"], ["admin", "Admins"], ["unassigned", "Unassigned"], ["active", "Active accounts"]] as const)
          .filter(([value]) => value !== "admin" || superAdmin)
          .map(([value, label]) => <button type="button" key={value} className="button button-ghost"
            aria-pressed={selected === value} onClick={() => { setSelected(value); setPage(0); }}>{label}</button>)}
      </div>
      {rows.map(({ key, label, account, member, leaderProfile }) => {
        const group = groupName.get(member?.group_id || "");
        const leader = leadersById.get(member?.leader_id || "");
        const mobile = member?.mobile_number || account?.mobile_number || leaderProfile?.phone;
        const leaderGroups = [...(groupsByLeader.get(leaderProfile?.id ?? "") ?? [])].join(", ");
        const phoneLink = callHref(mobile);
        const leaderCall = callHref(leader?.phone);
        const expanded = openPerson === key;
        const canEditAdditionalRoles = superAdmin && account && (account.role === "admin" || account.role === "super_admin");
        const canViewPinStatus = account && account.role !== "member" && (superAdmin || account.role === "leader");
        return (
          <div className="permission-row directory-row" key={key}>
            <div className="member-info">
              <button type="button" className="directory-person-name" aria-expanded={expanded} aria-controls={`details-${key}`}
                onClick={() => setOpenPerson(expanded ? null : key)}>
                {member?.excel_id ? `${label} (${member.excel_id})` : label}<ChevronDown size={15} aria-hidden="true" />
              </button>
              <span>{mobile}{member && ` · ${member.account_status}`}</span>
              {account && account.role !== "member" && <span className="member-assignment">{member && account.mobile_number !== member.mobile_number ? `Login phone ${account.mobile_number} · ` : ""}{account.account_status === "active" ? "Login enabled" : "Login disabled"}</span>}
              {(member || leaderProfile) && <span className="directory-group-number">{group || leaderGroups || "No group"}</span>}
              {account?.alsoLeader && account.role !== "leader" && <span className="badge">Also Leader</span>}
              {canEditAdditionalRoles && (
                <fieldset className="directory-extra-roles">
                  <legend>Additional roles</legend>
                  <label>
                    <input type="checkbox" checked={!!account.alsoLeader} disabled={saving}
                      aria-label={`Also serves as a Leader for ${label}`}
                      onChange={event => {
                        const enabled = event.target.checked;
                        runSave(() => changeLeaderAccess(account, enabled));
                      }} />
                    Also serves as a Leader
                  </label>
                </fieldset>
              )}
              {canViewPinStatus && <InitialPin key={`${account.id}-${account.role}`} accountId={account.id} label={label}
                pinSet={account.credential_kind === "pin"} initialAssigned={account.initialPinAssigned}
                canAssign={(account.role === "leader" || (superAdmin && account.role === "admin")) && account.account_status === "active"} />}
            </div>
            {account && editable(account) ? <div className="role-select">
              <select aria-label={`Role for ${label}`} value={account.role} disabled={saving} onChange={event => {
                const role = event.target.value as Role;
                runSave(() => changeRole(account, role));
              }}>
                <option value="member">Member</option>
                <option value="leader">Leader</option>
                {superAdmin && <option value="admin">Admin</option>}
              </select>
              <ChevronDown size={17} aria-hidden="true" />
            </div> : (
              <span className="badge directory-role">{account?.role === "super_admin" ? "Super Admin" : account?.role === "admin" ? "Admin" : account?.role === "leader" || leaderProfile ? "Leader" : "Member"}</span>
            )}
            <div className="directory-row-actions">
              {phoneLink && <a className="button call-small" href={phoneLink} aria-label={`Call ${label}`}><Phone size={16} aria-hidden="true" /> Call</a>}
              {member && <>
                <button className="button button-ghost" aria-label={`Edit member record for ${label}`} onClick={() => setEditing(member)}><Pencil size={16} /></button>
                <button className="button button-danger" disabled={saving} aria-label={`Delete member record for ${label}`} onClick={() => runSave(() => removeMember(member))}><Trash2 size={16} /></button>
              </>}
              {account && editable(account) && <>
                <button className="button button-ghost directory-revoke" disabled={saving} onClick={() => runSave(() => changeAccess(account))}>{account.account_status === "active" ? "Disable login" : "Enable login"}</button>
                <button className="button button-ghost directory-revoke" disabled={saving} onClick={() => runSave(() => remove(account))}>{account.role === "member" ? "Remove account" : "Remove login"}</button>
              </>}
            </div>
            {expanded && (
              <div className="directory-expanded" id={`details-${key}`}>
              <dl className="person-details">
                <div><dt>Full name</dt><dd>{member?.excel_id ? `${label} (${member.excel_id})` : label}</dd></div>
                <div><dt>Mobile number</dt><dd>{phoneLink ? <a href={phoneLink}>{mobile}</a> : "Unavailable"}</dd></div>
                {member && <>
                  <div><dt>Group</dt><dd>{group || "Not assigned"}</dd></div>
                  <div><dt>Assigned leader</dt><dd>{leader?.label || "Not assigned"}</dd></div>
                  <div><dt>Leader’s phone</dt><dd>{leaderCall ? <a href={leaderCall}>{leader?.phone}</a> : "Unavailable"}</dd></div>
                </>}
                {account && <div><dt>Login status</dt><dd>{account.account_status === "active" ? "Enabled" : "Disabled"}</dd></div>}
              </dl>
              </div>
            )}
          </div>
        );
      })}
      {!visible.length && <div className="empty">No people match this view.</div>}
      {visible.length > PAGE_SIZE && <nav className="directory-pagination" aria-label="Directory pages">
        <button className="button button-ghost" disabled={!currentPage} onClick={() => setPage(currentPage - 1)}>Previous</button>
        <span>{currentPage * PAGE_SIZE + 1}–{Math.min((currentPage + 1) * PAGE_SIZE, visible.length)} of {visible.length}</span>
        <button className="button button-ghost" disabled={(currentPage + 1) * PAGE_SIZE >= visible.length} onClick={() => setPage(currentPage + 1)}>Next</button>
      </nav>}
    </section>
    {editing !== undefined && <MemberEditor member={editing} groups={groups} leaders={leaders} onClose={() => setEditing(undefined)}
      onSaved={(member, linkedAccount) => {
        setMemberRows(previous => previous.some(item => item.id === member.id) ? previous.map(item => item.id === member.id ? member : item) : [...previous, member]);
        if (linkedAccount) setAccounts(previous => [...previous.filter(item => item.id !== linkedAccount.id), linkedAccount]);
        setEditing(undefined);
        setSelected("all");
        setQuery(member.member_name);
        setPage(0);
        setMessage("Member record saved.");
      }} />}
    {showAdd && (
      <div className="modal-backdrop">
        <form className="card modal-card" onSubmit={event => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          runSave(() => add(data));
        }}>
          <h2>Add account</h2>
          <label className="field"><span>Full name</span><input name="display_name" required /></label>
          <label className="field"><span>Mobile number</span><input name="mobile_number" type="tel" placeholder="+91 00000 00000" required /></label>
          <label className="field"><span>Role</span><select name="role" defaultValue={selected === "leader" || selected === "admin" ? selected : "member"}>
            <option value="member">Member</option><option value="leader">Leader</option>
            {superAdmin && <option value="admin">Admin</option>}
          </select></label>
          <div className="form-grid">
            <button type="button" className="button button-ghost" onClick={() => setShowAdd(false)}>Cancel</button>
            <button className="button button-green" disabled={saving}>{saving ? "Creating account…" : "Create account"}</button>
          </div>
        </form>
      </div>
    )}
  </>;
}
