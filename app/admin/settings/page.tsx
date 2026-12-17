import { AdminOfficers, type Officer } from "@/components/admin-officers";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Association Leadership" };
export default async function SettingsPage() {
  await requireRole("super_admin");
  const db = await createClient();
  const { data, error } = await db.from("association_officers")
    .select("office,full_name,mobile_number").overrideTypes<Officer[], { merge: false }>();
  return <main className="page">
    <div className="page-header"><div className="page-title">
      <h1>Association Leadership</h1>
      <p>Set the names and phone numbers shown to members and leaders.</p>
    </div></div>
    {error ? <p className="alert alert-error" role="alert">Contacts could not be loaded. Refresh to try again.</p> :
      <AdminOfficers initial={data ?? []} />}
  </main>;
}
