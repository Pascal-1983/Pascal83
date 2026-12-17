import defaults from "./project-defaults.json";

export function supabaseProjectUrl() {
  return (process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || defaults.url).replace(/\/+$/, "");
}

export function publicSupabaseConfig() {
  const url = supabaseProjectUrl();
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
    (url === defaults.url ? defaults.anonKey : null);
  if (!key || key.startsWith("sb_secret_")) return null;
  return { url, key };
}
