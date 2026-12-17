import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

const cookieName = "pascal83-member";
const lifetime = 60 * 60 * 8;

function signature(payload: string) {
  const key = process.env.SUPABASE_SECRET_KEY?.trim() || process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!key) throw new Error("Member session configuration is incomplete.");
  return createHmac("sha256", key).update(`pascal83-member:${payload}`).digest("base64url");
}

export async function startMemberSession(accountId: string) {
  const payload = `${accountId}.${Math.floor(Date.now() / 1000) + lifetime}`;
  const store = await cookies();
  store.set(cookieName, `${payload}.${signature(payload)}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: lifetime,
    path: "/association",
  });
}

export async function memberSessionAccountId() {
  const value = (await cookies()).get(cookieName)?.value;
  const parts = value?.match(/^([a-f0-9-]{36})\.(\d{10})\.([A-Za-z0-9_-]{43})$/);
  if (!parts || Number(parts[2]) <= Date.now() / 1000) return null;
  const expected = Buffer.from(signature(`${parts[1]}.${parts[2]}`));
  return timingSafeEqual(Buffer.from(parts[3]), expected) ? parts[1] : null;
}

export async function endMemberSession() {
  (await cookies()).set(cookieName, "", { path: "/association", maxAge: 0 });
}
