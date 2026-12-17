begin;

create or replace function public.set_staff_leader_role(p_actor uuid, p_account uuid, p_enabled boolean)
returns boolean language plpgsql set search_path = ''
as $$
declare
  target public.user_accounts%rowtype;
begin
  if not exists (
    select 1 from public.user_accounts where id = p_actor and role = 'super_admin'
      and account_status = 'active' and credential_kind = 'pin'
  ) then
    return false;
  end if;

  select * into target from public.user_accounts where id = p_account for update;
  if not found or target.role not in ('admin', 'super_admin') then
    return false;
  end if;

  if p_enabled then
    update public.leaders set account_status = 'active', updated_at = statement_timestamp()
      where account_id = p_account;
    if not found then
      insert into public.leaders (leader_name, mobile_number, account_id)
        values (coalesce(nullif(target.display_name, ''), 'Leader'), target.mobile_number, p_account)
        on conflict (mobile_number) do update set account_id = excluded.account_id,
          account_status = 'active', updated_at = statement_timestamp()
        where leaders.account_id is null or leaders.account_id = p_account;
      if not found then
        return false;
      end if;
    end if;
  else
    update public.leaders set account_id = null, updated_at = statement_timestamp()
      where account_id = p_account;
  end if;

  insert into public.audit_logs(user_id, action, entity_type, entity_id)
    values (p_actor, case when p_enabled then 'leader_role_added' else 'leader_role_removed' end,
      'user_account', p_account::text);
  return true;
end;
$$;

revoke all on function public.set_staff_leader_role(uuid,uuid,boolean) from public, anon, authenticated;
grant execute on function public.set_staff_leader_role(uuid,uuid,boolean) to service_role;
notify pgrst, 'reload schema';
commit;
