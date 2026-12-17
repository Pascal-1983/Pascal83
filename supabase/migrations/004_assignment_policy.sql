begin;

-- Look up the caller's own assignment without invoking the members RLS policy.
create or replace function public.is_assigned_leader(p_leader_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.members
    where account_id = public.current_account_id() and leader_id = p_leader_id
  );
$$;

revoke all on function public.is_assigned_leader(uuid) from public;
grant execute on function public.is_assigned_leader(uuid) to authenticated;

drop policy if exists leaders_read on public.leaders;
create policy leaders_read on public.leaders for select to authenticated using (
  public.current_role() in ('admin', 'super_admin')
  or account_id = public.current_account_id()
  or public.is_assigned_leader(id)
);

commit;
