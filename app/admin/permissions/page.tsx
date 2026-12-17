import { redirect } from "next/navigation";

export default async function PermissionsRedirect({ searchParams }: { searchParams: Promise<{ role?: string }> }) {
  const { role } = await searchParams;
  redirect(role === "member" || role === "leader" || role === "admin" ? `/admin/members?role=${role}` : "/admin/members");
}
