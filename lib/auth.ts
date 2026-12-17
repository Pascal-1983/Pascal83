import { redirect } from "next/navigation";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { publicSupabaseConfig } from "@/lib/supabase/public-config";

export type Role = "member" | "leader" | "admin" | "super_admin";
export type Account = { id: string; auth_user_id: string; mobile_number: string; role: Role; account_status: "active" | "inactive"; display_name: string | null };

export const getAccount = cache(async (): Promise<Account | null> => {
  if (!publicSupabaseConfig()) return null;
  const supabase = await createClient();
  const { data: token } = await supabase.auth.getClaims();
  const userId = token?.claims.sub;
  if (!userId) return null;
  const { data } = await supabase.from("user_accounts").select("id,auth_user_id,mobile_number,role,account_status,display_name").eq("auth_user_id", userId).maybeSingle();
  return data as Account | null;
});

export async function requireRole(...roles: Role[]) {
  const account = await getAccount();
  if (!account) redirect("/");
  if (account.account_status !== "active") redirect("/?error=inactive");
  if (!roles.includes(account.role)) redirect("/dashboard");
  return account;
}
