import { requireRole } from "@/lib/auth";
import { Topbar } from "@/components/topbar";
import { ChangePinForm } from "@/components/change-pin";

export default async function PinPage() {
  const account = await requireRole("leader", "admin", "super_admin");
  const roles = { member: "Member", leader: "Leader", admin: "Admin", super_admin: "Super Admin" };
  return <>
    <Topbar name={account.display_name || roles[account.role]} role={roles[account.role]} phone={account.mobile_number} />
    <main className="page member-page">
      <div className="page-title"><h1>Change PIN</h1><p>Enter your current PIN and choose a new one.</p></div>
      <ChangePinForm />
    </main>
  </>;
}
