import { AdminPermissions, type ManagedAccount } from "@/components/admin-permissions";
import type { DirectoryMember } from "@/components/admin-members";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { readAllRows } from "@/lib/supabase/read-all-rows";

export const metadata = { title: "People & Roles" };

export default async function PeoplePage({ searchParams }: {
  searchParams: Promise<{ role?: string; status?: string; new?: string }>;
}) {
  const [profile, params] = await Promise.all([requireRole("admin", "super_admin"), searchParams]);
  const initialFilter = params.role === "member" || params.role === "leader" || params.role === "unassigned" ||
    (params.role === "admin" && profile.role === "super_admin") ? params.role : params.status === "active" ? "active" : "all";
  const db = await createClient();
  const [members, accounts, groups, leaders, pendingPins] = await Promise.all([
    readAllRows((start, end) => db.from("members").select("id,account_id,excel_id,member_name,mobile_number,account_status,assignment_status,group_id,leader_id")
      .order("member_name").order("id").range(start, end)),
    readAllRows((start, end) => db.from("user_accounts").select("id,display_name,mobile_number,role,account_status,credential_kind")
      .order("display_name").order("id").range(start, end)),
    readAllRows((start, end) => db.from("groups").select("id,group_number").order("sort_order").order("id").range(start, end)),
    readAllRows((start, end) => db.from("leaders").select("id,account_id,account_status,leader_name,mobile_number")
      .order("leader_name").order("id").range(start, end)),
    createAdminClient().from("account_activation").select("account_id")
      .gt("expires_at", new Date().toISOString()),
  ]);
  const assignedPins = new Set(pendingPins.data?.map(item => item.account_id));
  const linkedLeaders = new Set(leaders.data?.filter(item => item.account_status === "active").map(item => item.account_id));
  return <main className="page">
    <div className="page-header"><div className="page-title"><h1>People &amp; roles</h1><p>Member records, assignments, roles and PIN setup.</p></div></div>
    {[members, accounts, groups, leaders].some(result => result.error) ? (
      <p className="alert alert-error">The people directory could not be loaded. Refresh to try again.</p>
    ) : (
      <AdminPermissions
        key={`${initialFilter}-${params.new === "1"}`}
        initial={((accounts.data || []) as ManagedAccount[]).map(account => ({
          ...account,
          alsoLeader: linkedLeaders.has(account.id),
          credential_kind: profile.role === "admin" && account.role !== "leader" ? null : account.credential_kind,
          initialPinAssigned: (account.role === "leader" || (profile.role === "super_admin" && account.role === "admin"))
            && assignedPins.has(account.id),
        }))}
        members={(members.data || []) as DirectoryMember[]}
        currentRole={profile.role}
        filter={initialFilter}
        startAdding={params.new === "1"}
        groups={(groups.data || []).map(item => ({ id: item.id, label: `Group ${item.group_number}` }))}
        leaders={(leaders.data || []).map(item => ({ id: item.id, label: item.leader_name, phone: item.mobile_number,
          accountId: item.account_id, active: item.account_status === "active" }))}
      />
    )}
  </main>;
}
