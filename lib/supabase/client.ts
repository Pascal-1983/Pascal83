import { createBrowserClient } from "@supabase/ssr";
import { publicSupabaseConfig } from "./public-config";

export function createClient() {
  const config = publicSupabaseConfig();
  if (!config) throw new Error("Supabase public configuration is incomplete.");
  return createBrowserClient(config.url, config.key);
}
