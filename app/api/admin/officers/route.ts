import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiSuperAdmin } from "@/lib/api-auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { callHref } from "@/lib/phone";

const officer = z.object({
  office: z.enum(["president", "secretary", "treasurer"]),
  full_name: z.string().trim().min(2, "Enter the full name.").max(160),
  mobile_number: z.string().transform(value => callHref(value)?.slice(4) ?? "")
    .refine(Boolean, "Enter a valid mobile number."),
});
export async function POST(request: Request) {
  const actor = await requireApiSuperAdmin(); if (!actor) return NextResponse.json({ error: "Super Admin access required." }, { status: 403 });
  const parsed = z.object({ officers: z.array(officer).min(1).max(3)
    .refine(rows => new Set(rows.map(row => row.office)).size === rows.length, "Each role can only be updated once.") })
    .safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid officer details." }, { status: 400 });
  const db = createAdminClient(); const rows = parsed.data.officers.map(item => ({ ...item, updated_by: actor.id, updated_at: new Date().toISOString() }));
  const { error } = await db.from("association_officers").upsert(rows, { onConflict: "office" }); if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  await db.from("audit_logs").insert({ user_id: actor.id, action: "association_officers_updated", entity_type: "settings", details: { offices: rows.map(row => row.office) } });
  return NextResponse.json({ ok: true });
}
