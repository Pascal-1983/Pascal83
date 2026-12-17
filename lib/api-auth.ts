import { createClient } from "@/lib/supabase/server";
export async function requireApiAdmin(){
  const db=await createClient(); const {data:{user}}=await db.auth.getUser(); if(!user)return null;
  const {data}=await db.from("user_accounts").select("id,role,account_status").eq("auth_user_id",user.id).maybeSingle();
  return (data?.role==="super_admin"||data?.role==="admin")&&data.account_status==="active"?data:null;
}
export async function requireApiSuperAdmin(){
  const db=await createClient(); const {data:{user}}=await db.auth.getUser(); if(!user)return null;
  const {data}=await db.from("user_accounts").select("id,role,account_status").eq("auth_user_id",user.id).maybeSingle();
  return data?.role==="super_admin"&&data.account_status==="active"?data:null;
}
