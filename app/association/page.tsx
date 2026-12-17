import { redirect } from "next/navigation";
import { Layers3 } from "lucide-react";
import { Topbar } from "@/components/topbar";
import { MemberContacts } from "@/components/member-contacts";
import { createAdminClient } from "@/lib/supabase/admin";
import { endMemberSession, memberSessionAccountId } from "@/lib/member-session";

export const metadata = { title: "Member Home" };

async function logout() {
  "use server";
  await endMemberSession();
  redirect("/");
}

export default async function AssociationPage() {
  const accountId = await memberSessionAccountId();
  if (!accountId) redirect("/");
  const db = createAdminClient();
  const { data: account, error } = await db.from("user_accounts")
    .select("members(account_status,member_name,excel_id,group_id,leader_id)").eq("id", accountId)
    .eq("role", "member").eq("account_status", "active").maybeSingle()
    .overrideTypes<{ members: { account_status: string; member_name: string; excel_id: string; group_id: string | null; leader_id: string | null }[] }, { merge: false }>();
  if (!account && !error) redirect("/");
  const records = account?.members ?? [];
  const activeRecords = records.filter(member => member.account_status === "active");
  if (records.length && !activeRecords.length) redirect("/");
  const assignment = activeRecords.length === 1 ? activeRecords[0] : null;
  const [group, leader, officers] = await Promise.all([
    assignment?.group_id ? db.from("groups").select("group_number").eq("id", assignment.group_id).maybeSingle() : null,
    assignment?.leader_id ? db.from("leaders").select("leader_name,mobile_number")
      .eq("id", assignment.leader_id).eq("account_status", "active").maybeSingle() : null,
    account ? db.from("association_officers").select("office,full_name,mobile_number") : null,
  ]);
  const loadError = error || group?.error;
  if (loadError) console.error("[pascal83/member-home]", { step: error ? "membership" : "group", code: loadError.code });
  return <>
    <Topbar name="Member" role="Member" memberLogout={logout} />
    <main className="page member-page">
      <section className="card dashboard-hero">
        <div className="hero-band">
          <h1>PASCAL 83</h1>
          <p>Pantheerankave High School Alumni Association</p>
          <p>SSLC Batch 1983</p>
        </div>
        <div className="member-content">
          {assignment && <h2>{assignment.member_name} ({assignment.excel_id})</h2>}
          <span className="group-pill"><Layers3 size={16} aria-hidden="true" /> Your group number</span>
          <div className="group-number">{group?.data ? `Group ${group.data.group_number}` : loadError ? "Unavailable" : "Not assigned"}</div>
          {loadError && <p className="alert" role="status">Group details are temporarily unavailable. Refresh to try again.</p>}
          {account && <MemberContacts leader={leader?.data ?? null} officers={officers?.data ?? []}
            leaderUnavailable={!!leader?.error} officersUnavailable={!!officers?.error} />}
        </div>
      </section>
      <form className="bottom-logout" action={logout}><button type="submit" className="button button-ghost">Log out</button></form>
    </main>
  </>;
}
