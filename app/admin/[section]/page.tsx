import { createClient } from "@/lib/supabase/server";
import { notFound, redirect } from "next/navigation";
const info = {
  groups: { title: "Manage Groups", desc: "Group numbers and membership totals." },
  history: { title: "Import History", desc: "Review completed Excel imports." },
  activity: { title: "Login Activity", desc: "Recent sign-ins recorded by the app." },
  audit: { title: "Audit Logs", desc: "Recorded administrative actions." },
};
export default async function SectionPage({ params }: { params: Promise<{ section: string }> }) {
 const { section } = await params;
 if (section === "leaders") redirect("/admin/members?role=leader");
 if (section === "assignments") redirect("/admin/members?role=unassigned");
 if (section === "security") redirect("/admin/activity");
 if (!Object.hasOwn(info, section)) notFound();
 const meta = info[section as keyof typeof info];
 const db = await createClient();
 let rows: any[] = [];
 let columns: string[] = [];
 if(section==="groups"){const {data}=await db.from("groups").select("group_number,status,members(count)").order("sort_order");rows=(data||[]).map((x:any)=>({Group:x.group_number,Members:x.members?.[0]?.count||0,Status:x.status}));columns=["Group","Members","Status"]}
 else if(section==="history"){const {data}=await db.from("import_history").select("file_name,mode,records_imported,import_status,imported_at").order("imported_at",{ascending:false}).limit(100);rows=(data||[]).map((x:any)=>({File:x.file_name,Mode:x.mode,Records:x.records_imported,Status:x.import_status,Date:new Date(x.imported_at).toLocaleString("en-IN")}));columns=["File","Mode","Records","Status","Date"]}
 else if(section==="activity"){const {data}=await db.from("login_activity").select("event,created_at,user_accounts(display_name,mobile_number)").order("created_at",{ascending:false}).limit(100);rows=(data||[]).map((x:any)=>({User:x.user_accounts?.display_name||x.user_accounts?.mobile_number||"Unknown",Event:x.event,Date:new Date(x.created_at).toLocaleString("en-IN")}));columns=["User","Event","Date"]}
 else if(section==="audit"){const {data}=await db.from("audit_logs").select("action,entity_type,created_at,user_accounts(display_name)").order("created_at",{ascending:false}).limit(100);rows=(data||[]).map((x:any)=>({Admin:x.user_accounts?.display_name||"System",Action:x.action,Record:x.entity_type||"—",Date:new Date(x.created_at).toLocaleString("en-IN")}));columns=["Admin","Action","Record","Date"]}
 return <main className="page"><div className="page-header"><div className="page-title"><span className="eyebrow">Administration</span><h1>{meta.title}</h1><p>{meta.desc}</p></div></div><section className="card">{rows.length?<div className="table-wrap"><table><thead><tr>{columns.map(c=><th key={c}>{c}</th>)}</tr></thead><tbody>{rows.map((r,i)=><tr key={i}>{columns.map(c=><td key={c}>{String(r[c]??"—")}</td>)}</tr>)}</tbody></table></div>:<div className="empty">No records are available yet.</div>}</section></main>}
