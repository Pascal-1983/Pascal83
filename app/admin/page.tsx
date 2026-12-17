import { AlertTriangle, ChevronDown, Layers3, ShieldCheck, UserCheck, Users, UsersRound } from "lucide-react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth";
import { OfficeBearerContacts } from "@/components/member-contacts";
import { readAllRows } from "@/lib/supabase/read-all-rows";
import { countRosterLeaders } from "@/lib/leader-roster";

export const metadata = { title: "Admin Dashboard" };

export default async function AdminPage() {
  const account = await requireRole("admin", "super_admin");
  const superAdmin = account.role === "super_admin";
  const db = await createClient();
  const people = "/admin/members";
  const [members, leaderProfiles, leaderAccounts, groups, unassigned, active, admins, recent, officers] = await Promise.all([
    db.from("members").select("id", { count: "exact", head: true }),
    readAllRows((start, end) => db.from("leaders").select("id,account_id,account_status")
      .eq("account_status", "active").order("id").range(start, end)),
    readAllRows((start, end) => db.from("user_accounts").select("id").eq("role", "leader").order("id").range(start, end)),
    superAdmin ? db.from("groups").select("id", { count: "exact", head: true }) : null,
    db.from("members").select("id", { count: "exact", head: true }).eq("assignment_status", "unassigned"),
    superAdmin
      ? db.from("user_accounts").select("id", { count: "exact", head: true }).eq("account_status", "active")
      : db.from("user_accounts").select("id", { count: "exact", head: true }).eq("account_status", "active").in("role", ["member", "leader"]),
    superAdmin ? db.from("user_accounts").select("id", { count: "exact", head: true }).eq("role", "admin") : null,
    db.from("audit_logs").select("id,action,entity_type,created_at").order("created_at", { ascending: false }).limit(6),
    db.from("association_officers").select("office,full_name,mobile_number"),
  ]);
  const leaderTotal = leaderProfiles.data && leaderAccounts.data
    ? countRosterLeaders(leaderProfiles.data, leaderAccounts.data) : null;
  const stats = [
    { label: "Total members", count: members.count, Icon: Users, href: people + "?role=member" },
    { label: "Total leaders", count: leaderTotal, Icon: UsersRound, href: people + "?role=leader" },
    ...(superAdmin ? [
      { label: "Admins", count: admins?.count, Icon: ShieldCheck, href: people + "?role=admin" },
      { label: "Total groups", count: groups?.count, Icon: Layers3, href: "/admin/groups" },
    ] : []),
    { label: "Unassigned members", count: unassigned.count, Icon: AlertTriangle, href: people + "?role=unassigned" },
    { label: superAdmin ? "Active accounts" : "Active managed accounts", count: active.count, Icon: UserCheck, href: people + "?status=active" },
  ];
  return (
    <main className="page">
      <div className="page-header">
        <div className="page-title">
          <span className="eyebrow">{superAdmin ? "Administration" : "Admin workspace"}</span>
          <h1>{superAdmin ? "Dashboard" : "Member & Leader Management"}</h1>
        </div>
        <div className="dashboard-actions">
          <Link className="button button-ghost" href={people}>All people &amp; roles</Link>
          <Link className="button button-ghost" href="/leader">Leader workspace</Link>
          <Link className="button button-green" href={people + "?new=1"}>+ Add member</Link>
        </div>
      </div>
      <div className="stats dashboard-stats">
        {stats.map(({ label, count, Icon, href }) => (
          <Link className="card stat stat-link" href={href} key={label}>
            <div className="stat-icon"><Icon size={21} aria-hidden="true" /></div>
            <strong>{count ?? "–"}</strong>
            <span>{label}</span>
          </Link>
        ))}
      </div>
      <details className="card activity-panel">
        <summary className="activity-heading">Recent activity <ChevronDown size={20} aria-hidden="true" /></summary>
        {recent.data?.length ? (
          <ul className="activity-list">
            {recent.data.map(entry => (
              <li key={entry.id}>
                <div><strong>{entry.action.replaceAll("_", " ")}</strong><small>{entry.entity_type || "System"}</small></div>
                <time dateTime={entry.created_at}>{new Date(entry.created_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" })}</time>
              </li>
            ))}
          </ul>
        ) : <div className="empty">{recent.error ? "Activity is unavailable." : "No administrative activity has been recorded yet."}</div>}
      </details>
      <OfficeBearerContacts officers={officers.data ?? []} unavailable={!!officers.error} />
    </main>
  );
}
