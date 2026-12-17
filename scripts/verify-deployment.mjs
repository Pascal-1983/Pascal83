import { existsSync, readFileSync } from "node:fs";
import { loadEnvFile } from "node:process";
import { createClient } from "@supabase/supabase-js";

const defaults = JSON.parse(readFileSync(new URL("../lib/supabase/project-defaults.json", import.meta.url), "utf8"));

function keyMatches(key, prefix, role) {
  if (key?.startsWith(prefix)) return true;
  if (!key || key.split(".").length !== 3) return false;
  try {
    return JSON.parse(Buffer.from(key.split(".")[1], "base64url").toString("utf8")).role === role;
  } catch {
    return false;
  }
}

async function verify() {
  if (existsSync(".env.local")) loadEnvFile(".env.local");
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || defaults.url).replace(/\/+$/, "");
  const publicKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
    (url === defaults.url ? defaults.anonKey : null);
  const serverKey = process.env.SUPABASE_SECRET_KEY?.trim() || process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  const project = URL.canParse(url || "") ? new URL(url) : null;
  if (!project || project.protocol !== "https:" || project.username || project.password ||
    project.search || project.hash || project.pathname !== "/") {
    throw new Error("Set NEXT_PUBLIC_SUPABASE_URL to the HTTPS project URL from the existing Pascal-83 project.");
  }
  if (!keyMatches(publicKey, "sb_publishable_", "anon")) {
    throw new Error("Set NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY or NEXT_PUBLIC_SUPABASE_ANON_KEY to the project's public key.");
  }
  if (!serverKey) throw new Error("The server key is missing. Set SUPABASE_SECRET_KEY or SUPABASE_SERVICE_ROLE_KEY.");
  if (!keyMatches(serverKey, "sb_secret_", "service_role")) {
    throw new Error("The server key has the wrong format. Use a Supabase sb_secret_ key or the legacy service_role key.");
  }

  const db = createClient(project.origin, serverKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: (request, options) => fetch(request, { ...options, signal: AbortSignal.timeout(10_000) }) },
  });
  const [publicSettings, pinConfig, admin] = await Promise.all([
    fetch(new URL("/auth/v1/settings", project), { headers: { apikey: publicKey }, signal: AbortSignal.timeout(10_000) }),
    db.from("credential_config").select("singleton").eq("singleton", true).maybeSingle(),
    db.from("user_accounts").select("id").eq("role", "super_admin").eq("account_status", "active")
      .eq("credential_kind", "pin").not("sign_in_email", "is", null).not("auth_user_id", "is", null).limit(1).maybeSingle(),
  ]);
  if (!publicSettings.ok) throw new Error("Supabase rejected the public key. Copy the key from the same project as the URL.");
  if ([pinConfig.status, admin.status].some(status => status === 401 || status === 403)) {
    throw new Error("Supabase refused access with the server key. Check that it comes from the same Supabase project.");
  }
  if (pinConfig.error || admin.error) throw new Error("Cannot read the PIN schema. Check the server key, Data API, and migration 005 in the existing project.");
  if (!pinConfig.data || !admin.data) throw new Error("This Supabase project has no ready Super Admin PIN. Use the existing Pascal-83 project or finish owner setup first.");
  console.log("Deployment check passed: Supabase keys, PIN schema, and active Super Admin are ready.");
}

try {
  await verify();
} catch (error) {
  console.error("PASCAL 83 deployment check:", error instanceof Error && error.name === "Error" && !error.cause
    ? error.message
    : "Could not reach Supabase. Check the project connection and try again.");
  process.exitCode = 1;
}
