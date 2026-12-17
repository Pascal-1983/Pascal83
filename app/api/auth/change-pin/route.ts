import { randomUUID } from "node:crypto";
import { createClient as createStatelessClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getAccount } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { publicSupabaseConfig } from "@/lib/supabase/public-config";
import { credentialPassword, credentialProblem } from "@/lib/credentials";

const pin = z.string().regex(/^\d{4}$/);
const fail = (error: string, status: number) => NextResponse.json({ error }, { status });
const unavailable = () => fail("Could not update your PIN. Please try again.", 503);

export async function POST(request: Request) {
  if (request.headers.get("sec-fetch-site") === "cross-site") return fail("Invalid request.", 400);
  const parsed = z.object({ current: pin, next: pin }).safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail("Enter both 4-digit PINs.", 400);
  const { current, next } = parsed.data;
  if (current === next) return fail("Choose a different PIN.", 400);
  const problem = credentialProblem(next);
  if (problem) return fail(problem, 400);

  try {
    const actor = await getAccount();
    if (!actor || actor.role === "member" || actor.account_status !== "active") return fail("Sign in as a leader or admin to change your PIN.", 401);
    const db = createAdminClient();
    const { data: ready } = await db.rpc("reserve_credential_attempt", { p_account: actor.id, p_purpose: "login" });
    if (ready !== true) return fail("Too many attempts. Wait up to 15 minutes.", 429);
    const [{ data: profile }, { data: config }] = await Promise.all([
      db.from("user_accounts").select("sign_in_email").eq("id", actor.id)
        .eq("auth_user_id", actor.auth_user_id).eq("credential_kind", "pin").single(),
      db.from("credential_config").select("derivation_key").eq("singleton", true).single(),
    ]);
    if (!profile?.sign_in_email || !config) return unavailable();

    const publicConfig = publicSupabaseConfig();
    if (!publicConfig) return unavailable();
    const verifier = createStatelessClient(publicConfig.url, publicConfig.key, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    const result = await verifier.auth.signInWithPassword({
      email: profile.sign_in_email,
      password: credentialPassword(actor.id, current, config.derivation_key),
    });
    if (result.error || result.data.user?.id !== actor.auth_user_id) return fail("Could not verify the current PIN.", 403);

    const email = `${randomUUID()}@accounts.pascal83.invalid`;
    const { data: created, error: createError } = await db.auth.admin.createUser({
      email, password: credentialPassword(actor.id, next, config.derivation_key), email_confirm: true,
    });
    if (createError || !created.user) return unavailable();
    const { data: updated, error: updateError } = await db.from("user_accounts")
      .update({ auth_user_id: created.user.id, sign_in_email: email, updated_at: new Date().toISOString() })
      .eq("id", actor.id).eq("auth_user_id", actor.auth_user_id).eq("account_status", "active")
      .select("id").maybeSingle();
    if (!updated) {
      if (!updateError) await db.auth.admin.deleteUser(created.user.id);
      return unavailable();
    }
    await db.from("credential_attempts").delete().eq("account_id", actor.id).eq("purpose", "login");
    const browserAuth = await createClient();
    await browserAuth.auth.signOut({ scope: "local" });
    return NextResponse.json({ ok: true });
  } catch {
    return unavailable();
  }
}
