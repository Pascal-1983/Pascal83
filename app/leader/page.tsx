import { Layers3, Users } from "lucide-react";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Topbar } from "@/components/topbar";
import { LogoutButton } from "@/components/logout-button";
import { OfficeBearerContacts } from "@/components/member-contacts";
import { callHref } from "@/lib/phone";
import { readAllRows } from "@/lib/supabase/read-all-rows";
import {
  LeaderMemberList,
  type LeaderMember,
} from "@/components/leader-member-list";

export const metadata = { title: "Leader Dashboard" };
export default async function LeaderPage({ searchParams }: {
  searchParams: Promise<{ leader?: string; view?: string }>;
}) {
  const [account, params] = await Promise.all([requireRole("leader", "admin", "super_admin"), searchParams]);
  const staffAccount = account.role !== "leader";
  const ownView = staffAccount && params.view === "own";
  const staff = staffAccount && !ownView;
  const db = await createClient();
  const leaderQuery = db.from("leaders").select("id,account_id,leader_name,mobile_number");
  const [{ data: availableLeaders }, officers] = await Promise.all([
    staff ? readAllRows((start, end) => db.from("leaders").select("id,account_id,leader_name,mobile_number")
      .eq("account_status", "active").order("leader_name").order("id").range(start, end)) :
      leaderQuery.eq("account_id", account.id).eq("account_status", "active"),
    db.from("association_officers").select("office,full_name,mobile_number"),
  ]);
  const choices = availableLeaders ?? [];
  if (ownView && !choices.length) redirect("/admin");
  const leader = choices.find(item => item.id === params.leader) ??
    choices.find(item => item.account_id === account.id) ?? choices[0];
  const { data: members, error: memberError } = leader
    ? await readAllRows((start, end) => db
        .from("members")
        .select("id,account_id,excel_id,member_name,mobile_number,group:groups(group_number)")
        .eq("leader_id", leader.id)
        .eq("account_status", "active")
        .order("member_name").order("id").range(start, end))
    : { data: [], error: null };
  const assignedMembers = (members || []) as unknown as (LeaderMember & { account_id: string | null })[];
  const linkedRows = leader?.account_id ? assignedMembers.filter(member => member.account_id === leader.account_id) : [];
  const leaderPhones = [callHref(leader?.mobile_number), !staff && callHref(account.mobile_number)].filter(Boolean);
  const phoneMatches = (linkedRows.length ? linkedRows : assignedMembers).filter(member => {
    const number = callHref(member.mobile_number);
    return number && leaderPhones.includes(number);
  });
  const ownMemberId = linkedRows.length === 1 ? linkedRows[0].id :
    phoneMatches.length === 1 ? phoneMatches[0].id : undefined;
  const groupNumbers = [...new Set(assignedMembers.flatMap(({ group }) => group ? [group.group_number] : []))];
  return (
    <div className="app-shell">
      <Topbar
        name={staff ? account.display_name || "Admin" : leader?.leader_name || account.display_name || "Leader"}
        role={staff ? account.role === "super_admin" ? "Super Admin" : "Admin" : "Leader"}
        phone={staff ? account.mobile_number : leader?.mobile_number || account.mobile_number}
        staffLeaderView={ownView}
      />
      <main className="page">
        <div className="page-header">
          <div className="page-title">
            <span className="eyebrow">PASCAL 83 · Leader dashboard</span>
            <h1>{staff ? "Leader workspace" : leader?.leader_name || "Leader profile"}</h1>
            <p>{staff ? "View and call members assigned to each leader." : "Your assigned members only."}</p>
          </div>
        </div>
        {staff && choices.length > 0 && (
          <form className="leader-workspace-picker" action="/leader">
            <label className="field"><span>View members assigned to</span>
              <select name="leader" defaultValue={leader?.id}>
                {choices.map(item => <option key={item.id} value={item.id}>{item.leader_name}</option>)}
              </select>
            </label>
            <button type="submit" className="button button-primary">View group</button>
          </form>
        )}
        <div className="card leader-summary"><div className="summary-part"><div className="stat-icon"><Layers3 size={21} /></div><strong>{groupNumbers.length ? groupNumbers.map(number => `Group ${number}`).join(", ") : "Not assigned"}</strong><span>Group number</span></div><div className="summary-part"><div className="stat-icon"><Users size={21} /></div><strong>{members?.length || 0}</strong><span>Total members</span></div></div>
        {memberError ? <p className="alert alert-error" role="alert">Could not load assigned members. Refresh and try again.</p> :
          <LeaderMemberList members={assignedMembers} ownMemberId={ownMemberId} />}
        <OfficeBearerContacts officers={officers.data ?? []} unavailable={!!officers.error} />
        <div className="bottom-logout"><LogoutButton /></div>
      </main>
    </div>
  );
}
