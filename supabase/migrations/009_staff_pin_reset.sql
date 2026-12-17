begin;

create or replace function public.reset_staff_pin(p_account uuid, p_actor uuid, p_hash text)
returns boolean language plpgsql set search_path = ''
as $$
declare
  actor_role public.user_role;
  target_role public.user_role;
  prior_credential text;
begin
  select role into actor_role from public.user_accounts
    where id = p_actor and account_status = 'active' and credential_kind = 'pin'
    for share;
  if actor_role is null or actor_role not in ('admin', 'super_admin') or p_actor = p_account then
    return false;
  end if;

  select role, credential_kind into target_role, prior_credential from public.user_accounts
    where id = p_account and account_status = 'active' for update;
  if target_role is null or not (target_role = 'leader' or (actor_role = 'super_admin' and target_role = 'admin')) then
    return false;
  end if;

  update public.user_accounts
    set auth_user_id = null, sign_in_email = null, credential_kind = null, updated_at = statement_timestamp()
    where id = p_account;
  insert into public.account_activation (account_id, issued_role, code_hash, expires_at)
    values (p_account, target_role, p_hash, statement_timestamp() + interval '24 hours')
    on conflict (account_id) do update set issued_role = excluded.issued_role,
      code_hash = excluded.code_hash, expires_at = excluded.expires_at, claim_id = null, claimed_until = null;
  delete from public.credential_attempts where account_id = p_account;
  insert into public.audit_logs (user_id, action, entity_type, entity_id)
    values (p_actor, case when prior_credential is null then 'activation_code_issued' else 'staff_pin_reset' end,
      'user_account', p_account::text);
  return true;
end;
$$;

revoke all on function public.reset_staff_pin(uuid,uuid,text) from public, anon, authenticated;
grant execute on function public.reset_staff_pin(uuid,uuid,text) to service_role;
notify pgrst, 'reload schema';
commit;
