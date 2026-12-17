import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireApiAdmin } from "@/lib/api-auth";
import { createAdminClient } from "@/lib/supabase/admin";

const roles = z.enum(["member", "leader", "admin"]);
const idSchema = z.string().uuid();

function revalidateLeaderScreens() {
  revalidatePath("/admin");
  revalidatePath("/admin/members");
  revalidatePath("/leader");
}

export async function POST(request: Request) {
  const actor = await requireApiAdmin(); if (!actor) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const parsed = z.object({ display_name: z.string().min(2).max(160), mobile_number: z.string().regex(/^\+[1-9]\d{7,14}$/), role: roles }).safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message }, { status: 400 });
  if (actor.role === "admin" && parsed.data.role === "admin") return NextResponse.json({ error: "Only the Super Admin can create Admins." }, { status: 403 });
  const db = createAdminClient();
  const { data, error } = await db.from("user_accounts").insert({ ...parsed.data, account_status: "active" }).select("id,display_name,mobile_number,role,account_status").single();
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  await db.from("audit_logs").insert({ user_id: actor.id, action: "account_created", entity_type: "user_account", entity_id: data.id, details: { role: data.role } });
  return NextResponse.json(data);
}

export async function PATCH(request: Request) {
  const actor = await requireApiAdmin(); if (!actor) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const parsed = z.union([
    z.object({ id: idSchema, role: roles }).strict(),
    z.object({ id: idSchema, account_status: z.enum(["active", "inactive"]) }).strict(),
    z.object({ id: idSchema, alsoLeader: z.boolean() }).strict(),
  ]).safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid role update." }, { status: 400 });
  const db = createAdminClient();
  if ("alsoLeader" in parsed.data) {
    if (actor.role !== "super_admin") return NextResponse.json({ error: "Only the Super Admin can change staff Leader access." }, { status: 403 });
    const { data, error } = await db.rpc("set_staff_leader_role", {
      p_actor: actor.id, p_account: parsed.data.id, p_enabled: parsed.data.alsoLeader,
    });
    if (error?.code === "PGRST202" || error?.code === "42883") return NextResponse.json({ error: "Apply Supabase migration 010 to enable combined staff and Leader roles." }, { status: 503 });
    if (error || !data) return NextResponse.json({ error: "Could not update Leader access. Check whether this number is linked to another account." }, { status: 409 });
    revalidateLeaderScreens();
    return NextResponse.json({ ok: true });
  }
  const { data: target } = await db.from("user_accounts").select("id,role,mobile_number,display_name").eq("id", parsed.data.id).maybeSingle();
  if (!target || target.role === "super_admin") return NextResponse.json({ error: "The Super Admin account cannot be changed." }, { status: 403 });
  if ("account_status" in parsed.data) {
    if (actor.role === "admin" && target.role === "admin") return NextResponse.json({ error: "Admins cannot modify other Admins." }, { status: 403 });
    const { account_status } = parsed.data;
    const { data, error } = await db.from("user_accounts").update({ account_status }).eq("id", target.id)
      .eq("role", target.role).select("id").maybeSingle();
    if (error || !data) return NextResponse.json({ error: "Could not change account access." }, { status: 400 });
    await db.from("audit_logs").insert({ user_id: actor.id, action: "account_access_changed", entity_type: "user_account", entity_id: target.id, details: { account_status } });
    return NextResponse.json({ ok: true });
  }
  if (actor.role === "admin" && (target.role === "admin" || parsed.data.role === "admin")) return NextResponse.json({ error: "Admins cannot create or modify other Admins." }, { status: 403 });
  const role = parsed.data.role;
  if (target.role === "leader" && role === "admin") {
    const linked = await db.from("leaders").select("id").eq("account_id", target.id).maybeSingle();
    if (linked.error) return NextResponse.json({ error: "Could not verify the Leader assignment." }, { status: 503 });
    if (!linked.data) {
      const match = await db.from("leaders").select("id,account_id").eq("mobile_number", target.mobile_number).maybeSingle();
      if (match.error) return NextResponse.json({ error: "Could not verify the Leader assignment." }, { status: 503 });
      if (match.data?.account_id) return NextResponse.json({ error: "This Leader profile is linked to another account." }, { status: 409 });
      const saved = match.data
        ? await db.from("leaders").update({ account_id: target.id, account_status: "active" })
          .eq("id", match.data.id).is("account_id", null).select("id").maybeSingle()
        : await db.from("leaders").insert({ leader_name: target.display_name || "Leader",
          mobile_number: target.mobile_number, account_id: target.id }).select("id").maybeSingle();
      if (saved.error || !saved.data) return NextResponse.json({ error: "Could not preserve the Leader assignment." }, { status: 409 });
    }
  }
  const resetPin = target.role !== role && (role === "member" || target.role === "member" || role === "admin");
  const { data: updated, error } = await db.from("user_accounts").update({
    role, ...(resetPin ? { auth_user_id: null, credential_kind: null, sign_in_email: null } : {}),
  }).eq("id", target.id).eq("role", target.role).select("id").maybeSingle();
  if (error || !updated) return NextResponse.json({ error: "The role could not be updated. Reload and try again." }, { status: 409 });
  if (parsed.data.role === "leader") await db.from("leaders").upsert({ leader_name: target.display_name || "Leader", mobile_number: target.mobile_number, account_id: target.id }, { onConflict: "mobile_number" });
  else if (role === "member") await db.from("leaders").update({ account_id: null }).eq("account_id", target.id);
  await db.from("audit_logs").insert({ user_id: actor.id, action: "role_changed", entity_type: "user_account", entity_id: target.id, details: { from: target.role, to: parsed.data.role } });
  revalidateLeaderScreens();
  return NextResponse.json({ ok: true });
}

export async function DELETE(request: Request) {
  const actor = await requireApiAdmin(); if (!actor) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const id = new URL(request.url).searchParams.get("id"); if (!id || !idSchema.safeParse(id).success) return NextResponse.json({ error: "Invalid ID" }, { status: 400 });
  const db = createAdminClient(); const { data: target } = await db.from("user_accounts").select("id,auth_user_id,role").eq("id", id).maybeSingle();
  if (!target || target.role === "super_admin") return NextResponse.json({ error: "The Super Admin account cannot be removed." }, { status: 403 });
  if (actor.role === "admin" && target.role === "admin") return NextResponse.json({ error: "Admins cannot remove other Admins." }, { status: 403 });
  if (target.auth_user_id) await db.auth.admin.deleteUser(target.auth_user_id);
  await db.from("user_accounts").delete().eq("id", target.id);
  await db.from("audit_logs").insert({ user_id: actor.id, action: "account_removed", entity_type: "user_account", entity_id: target.id, details: { role: target.role } });
  return NextResponse.json({ ok: true });
}
