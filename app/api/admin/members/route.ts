import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiAdmin } from "@/lib/api-auth";
import { createAdminClient } from "@/lib/supabase/admin";
const schema = z.object({
  id: z.string().uuid().optional(),
  excel_id: z.string().min(1).max(40),
  member_name: z.string().min(2).max(160),
  mobile_number: z.string().transform(value => {
    const compact = value.replace(/[\s().-]/g, "");
    return /^\d{10}$/.test(compact) ? `+91${compact}` : compact;
  }).pipe(z.string().regex(/^\+[1-9]\d{7,14}$/, "Enter a valid mobile number.")),
  group_id: z.string().uuid().or(z.literal("")).optional(),
  leader_id: z.string().uuid().or(z.literal("")).optional(),
  account_status: z.enum(["active", "inactive"]),
});
async function mutate(req: Request, method: "insert" | "update") {
  const actor = await requireApiAdmin();
  if (!actor) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success)
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message },
      { status: 400 },
    );
  const { id, ...input } = parsed.data;
  if (method === "update" && !id) return NextResponse.json({ error: "A member ID is required." }, { status: 400 });
  const payload = {
    ...input,
    group_id: input.group_id || null,
    leader_id: input.leader_id || null,
    assignment_status: input.leader_id ? "assigned" : "unassigned",
  };
  const db = createAdminClient();
  const q =
    method === "insert"
      ? db.from("members").insert(payload).select().single()
      : db.from("members").update(payload).eq("id", id!).select().single();
  const { data, error } = await q;
  if (error)
    return NextResponse.json({ error: error.message }, { status: 400 });
  let linkedAccount;
  if (method === "insert" && /^\+91\d{10}$/.test(data.mobile_number)) {
    const matches = await db.from("members").select("id", { count: "exact", head: true }).eq("mobile_number", data.mobile_number);
    if (!matches.error && matches.count === 1) {
      // Do not replace another account or silently merge two member records with a shared phone.
      const created = await db.from("user_accounts").upsert({
        display_name: data.member_name, mobile_number: data.mobile_number,
        role: "member", account_status: data.account_status,
      }, { onConflict: "mobile_number", ignoreDuplicates: true })
        .select("id,display_name,mobile_number,role,account_status,credential_kind").maybeSingle();
      if (created.data) {
        const linked = await db.from("members").update({ account_id: created.data.id })
          .eq("id", data.id).is("account_id", null).select("id").maybeSingle();
        if (linked.data) {
          data.account_id = created.data.id;
          linkedAccount = created.data;
        }
      }
    }
  }
  await db
    .from("audit_logs")
    .insert({
      user_id: actor.id,
      action: method === "insert" ? "member_created" : "member_updated",
      entity_type: "member",
      entity_id: data.id,
      details: { name: data.member_name },
    });
  return NextResponse.json({ ...data, linkedAccount });
}
export async function POST(req: Request) {
  return mutate(req, "insert");
}
export async function PATCH(req: Request) {
  return mutate(req, "update");
}
export async function DELETE(req: Request) {
  const actor = await requireApiAdmin();
  if (!actor) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const id = new URL(req.url).searchParams.get("id");
  if (!id || !z.string().uuid().safeParse(id).success)
    return NextResponse.json({ error: "Invalid ID" }, { status: 400 });
  const db = createAdminClient();
  const { data, error } = await db
    .from("members")
    .delete()
    .eq("id", id)
    .select("member_name")
    .single();
  if (error)
    return NextResponse.json({ error: error.message }, { status: 400 });
  await db
    .from("audit_logs")
    .insert({
      user_id: actor.id,
      action: "member_deleted",
      entity_type: "member",
      entity_id: id,
      details: { name: data.member_name },
    });
  return NextResponse.json({ ok: true });
}
