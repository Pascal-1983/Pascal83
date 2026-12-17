import { requireRole } from "@/lib/auth";
import { Topbar } from "@/components/topbar";
import { AdminMobileNav, AdminNav } from "@/components/admin-nav";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const account = await requireRole("admin", "super_admin");
  const isSuperAdmin = account.role === "super_admin";
  return (
    <div className="app-shell">
      <Topbar
        name={account.display_name || (isSuperAdmin ? "Super Admin" : "Admin")}
        role={isSuperAdmin ? "Super Admin" : "Admin"}
        phone={account.mobile_number}
      />
      <div className="admin-layout">
        <AdminNav isSuperAdmin={isSuperAdmin} />
        <div className="admin-main">{children}</div>
      </div>
      <AdminMobileNav />
    </div>
  );
}
