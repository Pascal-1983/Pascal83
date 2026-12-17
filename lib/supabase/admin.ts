import { createClient } from "@supabase/supabase-js";
import { supabaseProjectUrl } from "./public-config";

export class MissingSupabaseServerKeyError extends Error {
  constructor() {
    super("Set SUPABASE_SECRET_KEY or SUPABASE_SERVICE_ROLE_KEY in the deployment environment.");
  }
}

export function createAdminClient() {
  const url = supabaseProjectUrl();
  const key = process.env.SUPABASE_SECRET_KEY?.trim() || process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!key) throw new MissingSupabaseServerKeyError();
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}
