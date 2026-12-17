"use client";
import { LogOut } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export function LogoutButton({ compact = false }: { compact?: boolean }) {
  return <button className={compact ? "button button-ghost" : "button button-ghost"} onClick={async () => {
    await createClient().auth.signOut();
    window.location.href = "/";
  }} aria-label="Log out"><LogOut size={18}/>{compact ? "" : "Log out"}</button>;
}
