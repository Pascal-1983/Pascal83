import { NextResponse } from "next/server";
import { z } from "zod";
import { getAccount } from "@/lib/auth";
import { credentialProblem, initialPinHash } from "@/lib/credentials";
import { createAdminClient } from "@/lib/supabase/admin";

export async function POST(request: Request) {
  if (request.headers.get("sec-fetch-site") === "cross-site") {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const actor = await getAccount();
  if (!actor || (actor.role !== "super_admin" && actor.role !== "admin") || actor.account_status !== "active") {
    return NextResponse.json({ error: "You cannot manage this PIN." }, { status: 403 });
  }

  const input = z.object({ accountId: z.string().uuid(), pin: z.string().regex(/^\d{4}$/) }).safeParse(await request.json().catch(() => null));
  if (!input.success) return NextResponse.json({ error: "Choose a valid account." }, { status: 400 });
  const { accountId, pin } = input.data;
  const problem = credentialProblem(pin);
  if (problem) return NextResponse.json({ error: problem }, { status: 400 });
  const db = createAdminClient();
  const { data: config } = await db.from("credential_config").select("derivation_key").eq("singleton", true).single();
  if (!config) return NextResponse.json({ error: "PIN setup is unavailable." }, { status: 503 });
  const { data: issued, error } = await db.rpc("reset_staff_pin", {
    p_account: accountId, p_actor: actor.id, p_hash: initialPinHash(accountId, pin, config.derivation_key),
  });
  if (error?.code === "PGRST202" || error?.code === "42883") {
    return NextResponse.json({ error: "Apply Supabase migration 009 to enable staff PIN resets." }, { status: 503 });
  }
  if (error) return NextResponse.json({ error: "Could not set a temporary PIN." }, { status: 503 });
  if (!issued) return NextResponse.json({ error: "You cannot manage this account’s PIN." }, { status: 403 });

  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
