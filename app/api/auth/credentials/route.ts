import { randomUUID } from "node:crypto";
import { after, NextResponse } from "next/server";
import { z } from "zod";
import { activationHash, credentialPassword, credentialProblem, initialPinHash } from "@/lib/credentials";
import { createAdminClient, MissingSupabaseServerKeyError } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { startMemberSession } from "@/lib/member-session";

const phone = z.string().regex(/^\+91\d{10}$/);
const secret = z.string().regex(/^\d{4}$/);
const workspace = z.enum(["staff", "leader"]).optional();
const input = z.discriminatedUnion("action", [
  z.object({ action: z.literal("identify"), phone }),
  z.object({ action: z.literal("member"), phone }),
  z.object({ action: z.literal("login"), phone, secret, workspace }),
  z.object({
    action: z.literal("activate"), phone, secret, workspace,
    code: z.string().max(64).transform(value => value.replace(/[\s-]/g, "").toLowerCase())
      .pipe(z.string().regex(/^(?:\d{4}|[0-9a-f]{32})$/)),
  }),
]);

const failure = (error: string, status: number) => NextResponse.json({ error }, { status });
function unavailable(step: string, code?: string) {
  const safeCode = code && /^[a-zA-Z0-9_-]{1,48}$/.test(code) ? code : undefined;
  console.error("[pascal83/sign-in]", { step, code: safeCode });
  return failure("Sign-in is temporarily unavailable. Please try again or contact the association administrator.", 503);
}
const invalidCode = () => failure("The initial PIN or setup code is invalid or expired. Contact the person who assigned it.", 400);
const invalidLogin = () => failure("The phone number or PIN is incorrect.", 401);

export async function POST(request: Request) {
  if (request.headers.get("sec-fetch-site") === "cross-site" ||
      !request.headers.get("content-type")?.startsWith("application/json")) {
    return failure("Invalid sign-in request.", 400);
  }
  const parsed = input.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return failure("Check the phone number and sign-in details.", 400);
  const details = parsed.data;

  try {
    const db = createAdminClient();
    if (details.action === "identify" || details.action === "member") {
      const columns = details.action === "identify" ? "id,role,account_status" : "id,role,account_status,members(account_status)";
      const { data, error } = await db.from("user_accounts").select(columns)
        .eq("mobile_number", details.phone).maybeSingle()
        .overrideTypes<{ id: string; role: string; account_status: string; members?: { account_status: string }[] }, { merge: false }>();
      if (error) return unavailable("identify", error.code);
      const pinRequired = !!data && data.role !== "member";
      const headers = { "Cache-Control": "no-store" };
      if (details.action === "identify" || pinRequired) {
        let staffRole: "admin" | "super_admin" | undefined;
        if (data?.account_status === "active" && (data.role === "admin" || data.role === "super_admin")) {
          const { data: leader } = await db.from("leaders").select("id")
            .eq("account_id", data.id).eq("account_status", "active").maybeSingle();
          if (leader) staffRole = data.role;
        }
        return NextResponse.json({ pinRequired, ...(staffRole && { staffRole }) }, { headers });
      }
      if (!data || data.account_status !== "active" ||
        (data.members?.length && !data.members.some(member => member.account_status === "active"))) {
        return failure("This mobile number is unavailable for sign-in. Check the number or contact the association.", 401);
      }
      await startMemberSession(data.id);
      return NextResponse.json({ destination: "/association" }, { headers });
    }
    const { data: account, error } = await db.from("user_accounts")
      .select("id,role,auth_user_id,account_status,credential_kind,sign_in_email")
      .eq("mobile_number", details.phone).maybeSingle();
    if (error) return unavailable("account", error.code);
    if (!account || account.account_status !== "active" || account.role === "member") {
      return details.action === "activate" ? invalidCode() : invalidLogin();
    }
    const destination = account.role === "leader" ? "/leader" :
      details.workspace === "leader" ? "/leader?view=own" : "/admin";

    const pending = account.credential_kind !== "pin";
    const [{ data: allowed, error: rateError }, { data: config, error: keyError }] = await Promise.all([
      db.rpc("reserve_credential_attempt", {
        p_account: account.id, p_purpose: pending || details.action === "activate" ? "activate" : "login",
      }),
      db.from("credential_config").select("derivation_key").eq("singleton", true).single(),
    ]);
    if (rateError) return unavailable("attempt-limit", rateError.code);
    if (!allowed) return failure("Too many attempts. Wait up to 15 minutes before trying again.", 429);

    if (keyError || !config) return unavailable("pin-configuration", keyError?.code);
    const temporaryHash = (pin: string) => initialPinHash(account.id, pin, config.derivation_key);

    if (details.action === "login" && pending) {
      const { data: invitation, error: invitationError } = await db.from("account_activation")
        .select("account_id").eq("account_id", account.id).eq("issued_role", account.role)
        .eq("code_hash", temporaryHash(details.secret)).gt("expires_at", new Date().toISOString()).maybeSingle();
      if (invitationError) return unavailable("initial-pin", invitationError.code);
      return invitation ? NextResponse.json({ setupRequired: true }) : invalidLogin();
    }

    const password = credentialPassword(account.id, details.secret, config.derivation_key);
    if (details.action === "activate") {
      const claim = randomUUID();
      const now = new Date().toISOString();
      const { data: claimed, error: claimError } = await db.from("account_activation")
        .update({ claim_id: claim, claimed_until: new Date(Date.now() + 120_000).toISOString() })
        .eq("account_id", account.id).eq("code_hash", details.code.length === 4 ? temporaryHash(details.code) : activationHash(details.code))
        .eq("issued_role", account.role).gt("expires_at", now)
        .or(`claimed_until.is.null,claimed_until.lte.${now}`).select("account_id").maybeSingle();
      if (claimError) return unavailable("activation-claim", claimError.code);
      if (!claimed) return invalidCode();

      async function releaseClaim() {
        await db.from("account_activation").update({ claim_id: null, claimed_until: null })
          .eq("account_id", account!.id).eq("claim_id", claim);
      }

      const problem = details.code === details.secret ? "Choose a PIN different from your initial PIN." : credentialProblem(details.secret);
      if (problem) {
        await releaseClaim();
        return failure(problem, 400);
      }

      // A fresh Auth identity prevents old sessions retaining access after a reset.
      const email = `${claim}@accounts.pascal83.invalid`;
      const { data: created, error: createError } = await db.auth.admin.createUser({
        email, password, email_confirm: true,
      });
      if (createError || !created.user) {
        await releaseClaim();
        return unavailable("auth-user-create", createError?.code);
      }
      const { data: completed, error: finishError } = await db.rpc("finish_account_activation", {
        p_account: account.id, p_claim: claim, p_auth_user: created.user.id, p_email: email,
      });
      if (!completed) {
        // A definite rejection leaves this newly created Auth user unlinked.
        if (!finishError) await db.auth.admin.deleteUser(created.user.id);
        await releaseClaim();
        return finishError ? unavailable("activation-finish", finishError.code) : invalidCode();
      }
      const client = await createClient();
      const signedIn = await client.auth.signInWithPassword({ email, password });
      if (signedIn.error || !signedIn.data.session || signedIn.data.user?.id !== created.user.id) {
        if (signedIn.data.session) await client.auth.signOut({ scope: "local" });
        return NextResponse.json({ activated: true });
      }
      after(() => recordLogin(account.id, created.user.id));
      return NextResponse.json({ ok: true, destination });
    }

    if (!account.auth_user_id || !account.sign_in_email ||
        account.credential_kind !== "pin") {
      return invalidLogin();
    }
    const client = await createClient();
    const result = await client.auth.signInWithPassword({ email: account.sign_in_email, password });
    if (result.error) {
      if (result.error.status === 429) return failure("Too many attempts. Please wait before trying again.", 429);
      return result.error.code === "invalid_credentials" ? invalidLogin() : unavailable("auth-password", result.error.code);
    }
    if (!result.data.session || result.data.user?.id !== account.auth_user_id) {
      await client.auth.signOut({ scope: "local" });
      return unavailable("auth-session");
    }
    await db.from("credential_attempts").delete().eq("account_id", account.id).eq("purpose", "login");
    after(() => recordLogin(account.id, result.data.user.id));
    return NextResponse.json({ ok: true, destination });
  } catch (error) {
    return unavailable(error instanceof MissingSupabaseServerKeyError ? "missing-server-key" : "configuration-or-network");
  }
}

async function recordLogin(accountId: string, authId: string) {
  const db = createAdminClient();
  const results = await Promise.all([
    db.from("user_accounts").update({ last_login_at: new Date().toISOString() })
      .eq("id", accountId).eq("auth_user_id", authId),
    db.from("login_activity").insert({ user_id: accountId, event: "login_success" }),
  ]);
  if (results.some(result => result.error)) console.error("[pascal83/sign-in] Unable to record login activity");
}
