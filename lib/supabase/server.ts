import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { publicSupabaseConfig } from "./public-config";

export async function createClient() {
  const config = publicSupabaseConfig();
  if (!config) throw new Error("Supabase public configuration is incomplete.");
  const cookieStore = await cookies();
  return createServerClient(
    config.url,
    config.key,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll(cookiesToSet) {
          try { cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options)); }
          catch { /* Server components cannot write cookies; middleware refreshes them. */ }
        }
      }
    }
  );
}
