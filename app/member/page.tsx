import { UsersRound } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Topbar } from "@/components/topbar";
import { MemberContacts, type MemberLeader } from "@/components/member-contacts";
import { LogoutButton } from "@/components/logout-button";

export const metadata = { title: "Member Dashboard" };

export default async function MemberPage() {
  const account = await requireRole("member");
  const db = await createClient();
  const { data: member } = await db
    .from("members")
    .select(
      "excel_id, member_name, group:groups(group_number), leader:leaders(leader_name,mobile_number)",
    )
    .eq("account_id", account.id)
    .maybeSingle();
  const group = member?.group as unknown as { group_number: string } | null;
  const leader = (member?.leader as unknown as MemberLeader | null) ?? null;
  const { data: officers } = await db
    .from("association_officers")
    .select("office,full_name,mobile_number");
  return (
    <div className="app-shell">
      <Topbar
        name={member?.member_name || account.display_name || "Member"}
        role="Member"
        phone={account.mobile_number}
      />
      <main className="page member-page">
        <div className="page-header">
          <div className="page-title">
            <span className="eyebrow">Member dashboard</span>
            <h1>Welcome, {member ? `${member.member_name} (${member.excel_id})` : "Friend"}</h1>
            <p>Your private PASCAL 83 group information.</p>
          </div>
        </div>
        <section className="card dashboard-hero">
          <div className="hero-band">
            <h2>PASCAL 83</h2>
            <p>PANTHEERANKAVE HIGH SCHOOL</p>
            <p>ALUMNI ASSOCIATION · SSLC BATCH 1983</p>
          </div>
          <div className="member-content">
            <span className="group-pill">
              <UsersRound
                size={14}
                style={{ verticalAlign: "-2px", marginRight: 6 }}
              />
              YOUR GROUP NUMBER
            </span>
            <div className="group-number">
              {group?.group_number
                ? `GROUP ${String(group.group_number).padStart(2, "0")}`
                : "NOT ASSIGNED"}
            </div>
            <MemberContacts leader={leader} officers={officers ?? []} />
          </div>
        </section>
        <div className="bottom-logout"><LogoutButton /></div>
      </main>
    </div>
  );
}
