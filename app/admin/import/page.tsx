import { ExcelImport } from "@/components/excel-import";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
export const metadata = { title: "Excel Import" };
export default async function ImportPage() {
  await requireRole("super_admin");
  const db = await createClient();
  const latest = await db.from("import_history")
    .select("file_name, imported_at")
    .eq("import_status", "completed")
    .order("imported_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return (
    <main className="page">
      <div className="page-header">
        <div className="page-title">
          <span className="eyebrow">Data management</span>
          <h1>Replace roster from Excel</h1>
          <p>The workbook becomes the new member, leader and group roster.</p>
        </div>
      </div>
      <ExcelImport />
        <section className="card" style={{ padding: 20, marginTop: 16 }}>
          <h2 style={{ fontSize: 18 }}>Last saved import</h2>
          {latest.error ? <p>Import history is unavailable. Refresh to try again.</p> :
            latest.data ? (
              <p>{latest.data.file_name} · {new Intl.DateTimeFormat("en-IN", {
                dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata",
              }).format(new Date(latest.data.imported_at))}</p>
            ) : <p>No workbook has been saved yet.</p>}
          <a className="button button-ghost" href="/admin/history">Import history</a>
        </section>
    </main>
  );
}
