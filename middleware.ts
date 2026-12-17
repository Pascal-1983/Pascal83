import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { publicSupabaseConfig } from "@/lib/supabase/public-config";

export async function middleware(request:NextRequest){
 let response=NextResponse.next({request});
 const config = publicSupabaseConfig();
 if (!config) return response;
 const supabase=createServerClient(config.url,config.key,{cookies:{getAll:()=>request.cookies.getAll(),setAll(items){items.forEach(({name,value})=>request.cookies.set(name,value));response=NextResponse.next({request});items.forEach(({name,value,options})=>response.cookies.set(name,value,options))}}});
 await supabase.auth.getClaims(); return response;
}
export const config={matcher:["/((?!api/auth/credentials|association|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"]};
