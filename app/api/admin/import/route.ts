import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireApiSuperAdmin } from "@/lib/api-auth";
import { createAdminClient } from "@/lib/supabase/admin";
const row = z.object({
  Id: z.string().min(1),
  "Member Name": z.string().min(1),
  "Mobile Number": z.string().regex(/^\+[1-9]\d{7,14}$/),
  Group: z.string().min(1),
  "Leader Name": z.string().min(1),
  "Leader Mobile Number": z.string(),
});
const body = z.object({
  fileName: z.string().regex(/\.xlsx$/i),
  confirmReplacement: z.literal(true),
  rows: z.array(row).min(1).max(5000),
});
export async function POST(req: Request) {
  const actor = await requireApiSuperAdmin();
  if (!actor) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success)
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid import" },
      { status: 400 },
    );
  const ids = new Set(parsed.data.rows.map(row => row.Id));
  if (ids.size !== parsed.data.rows.length) {
    return NextResponse.json({ error: "Each workbook row must have a unique member ID." }, { status: 400 });
  }
  const db = createAdminClient();
  const { data, error } = await db.rpc("replace_pascal83_roster", {
    p_rows: parsed.data.rows,
    p_file_name: parsed.data.fileName,
    p_actor: actor.id,
  });
  if (error?.code === "PGRST202" || error?.code === "42883")
    return NextResponse.json({ error: "Apply Supabase migration 008 before replacing the roster." }, { status: 503 });
  if (error)
    return NextResponse.json({ error: error.message }, { status: 400 });
  revalidatePath("/admin");
  revalidatePath("/admin/members");
  revalidatePath("/admin/groups");
  revalidatePath("/admin/import");
  revalidatePath("/admin/history");
  revalidatePath("/admin/settings");
  revalidatePath("/leader");
  revalidatePath("/association");
  revalidatePath("/member");
  return NextResponse.json(data);
}
