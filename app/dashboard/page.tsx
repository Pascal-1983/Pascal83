import { redirect } from "next/navigation";
import { getAccount } from "@/lib/auth";

export default async function DashboardRouter() {
  const account = await getAccount();
  if (!account) redirect("/");
  if (account.account_status !== "active") redirect("/?error=inactive");
  redirect(account.role === "super_admin" || account.role === "admin" ? "/admin" : account.role === "leader" ? "/leader" : "/association");
}
