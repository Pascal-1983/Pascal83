import { redirect } from "next/navigation";
import { Brand } from "@/components/brand";
import { LoginForm } from "@/components/login-form";
import { getAccount } from "@/lib/auth";
import { AppHeader } from "@/components/app-header";

export default async function LoginPage() {
  const account = await getAccount();
  if (account?.account_status === "active" && account.role !== "member") redirect("/dashboard");
  return <><AppHeader/><main className="auth-page" style={{minHeight:"calc(100vh - 68px)"}}>
    <section className="auth-hero"><div className="hero-copy"><span className="eyebrow" style={{color:"#8fc5e7"}}>SSLC Batch 1983</span><h2>Old classmates.<br/>Enduring friendships.</h2><p>A private, secure home for the PASCAL 83 family—keeping every member connected with their group and leader.</p></div></section>
    <section className="auth-panel"><div className="auth-card"><Brand/><LoginForm/></div></section>
  </main></>;
}
