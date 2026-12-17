begin;

alter table public.user_accounts
  add column credential_kind text check (credential_kind = 'pin'),
  add column sign_in_email text;

-- Application access requires completed first-time setup.
create or replace function public.current_account_id()
returns uuid language sql stable security definer set search_path = ''
as $$
  select id from public.user_accounts
  where auth_user_id = auth.uid() and account_status = 'active' and credential_kind is not null;
$$;

create or replace function public.current_role()
returns public.user_role language sql stable security definer set search_path = ''
as $$
  select role from public.user_accounts
  where auth_user_id = auth.uid() and account_status = 'active' and credential_kind is not null;
$$;

alter policy officers_read on public.association_officers
  using (public.current_account_id() is not null);

create table public.account_activation (
  account_id uuid primary key references public.user_accounts(id) on delete cascade,
  issued_role public.user_role not null,
  code_hash text not null check (code_hash ~ '^[0-9a-f]{64}$'),
  expires_at timestamptz not null,
  claim_id uuid,
  claimed_until timestamptz
);

create table public.credential_attempts (
  account_id uuid references public.user_accounts(id) on delete cascade,
  purpose text check (purpose in ('login', 'activate')),
  attempts integer not null,
  window_started timestamptz not null,
  primary key (account_id, purpose)
);

alter table public.account_activation enable row level security;
alter table public.credential_attempts enable row level security;
revoke all on public.account_activation, public.credential_attempts from anon, authenticated;
grant select, insert, update, delete on public.account_activation, public.credential_attempts to service_role;

create table public.credential_config (
  singleton boolean primary key check (singleton),
  derivation_key text not null check (derivation_key ~ '^[0-9a-f]{64}$')
);
alter table public.credential_config enable row level security;
revoke all on public.credential_config from anon, authenticated;
grant select on public.credential_config to service_role;
insert into public.credential_config (singleton, derivation_key)
  values (true, replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''));

-- Increment before attempting authentication so concurrent requests share the limit.
create function public.reserve_credential_attempt(p_account uuid, p_purpose text)
returns boolean language plpgsql set search_path = ''
as $$
declare current_attempts integer;
begin
  insert into public.credential_attempts as existing (account_id, purpose, attempts, window_started)
  values (p_account, p_purpose, 1, statement_timestamp())
  on conflict (account_id, purpose) do update
  set attempts = case when existing.window_started <= statement_timestamp() - interval '15 minutes'
    then 1 else least(existing.attempts + 1, 6) end,
    window_started = case when existing.window_started <= statement_timestamp() - interval '15 minutes'
    then statement_timestamp() else existing.window_started end
  returning attempts into current_attempts;
  return current_attempts <= 5;
end;
$$;

-- Account row first, then activation row, for both issuance and completion.
create function public.issue_account_activation(p_account uuid, p_actor uuid, p_hash text)
returns boolean language plpgsql set search_path = ''
as $$
declare
  target_role public.user_role;
  actor_role public.user_role;
begin
  select role into actor_role from public.user_accounts
    where id = p_actor and account_status = 'active' and credential_kind = 'pin';
  select role into target_role from public.user_accounts
    where id = p_account and account_status = 'active' for update;
  if actor_role is null or target_role is null or p_actor = p_account or not (
    (actor_role = 'super_admin' and target_role <> 'super_admin')
    or (actor_role = 'leader' and target_role = 'member' and exists (
      select 1 from public.members m join public.leaders l on l.id = m.leader_id
      where m.account_id = p_account and l.account_id = p_actor
        and m.account_status = 'active' and l.account_status = 'active'
    ))
  ) then
    return false;
  end if;
  if exists (select 1 from public.user_accounts where id = p_account and credential_kind is not null) then
    return false;
  end if;
  insert into public.account_activation (account_id, issued_role, code_hash, expires_at)
    values (p_account, target_role, p_hash, statement_timestamp() + interval '24 hours')
    on conflict (account_id) do update set issued_role = excluded.issued_role,
      code_hash = excluded.code_hash, expires_at = excluded.expires_at, claim_id = null, claimed_until = null;
  delete from public.credential_attempts where account_id = p_account and purpose = 'activate';
  insert into public.audit_logs (user_id, action, entity_type, entity_id)
    values (p_actor, 'activation_code_issued', 'user_account', p_account::text);
  return true;
end;
$$;

create function public.finish_account_activation(
  p_account uuid, p_claim uuid, p_auth_user uuid, p_email text
)
returns boolean language plpgsql set search_path = ''
as $$
declare target_role public.user_role;
begin
  select role into target_role from public.user_accounts
    where id = p_account and account_status = 'active' for update;
  if target_role is null then return false; end if;
  delete from public.account_activation where account_id = p_account and claim_id = p_claim
    and expires_at > statement_timestamp() and claimed_until > statement_timestamp()
    and issued_role = target_role;
  if not found then return false; end if;
  update public.user_accounts set auth_user_id = p_auth_user, sign_in_email = p_email,
    credential_kind = 'pin',
    updated_at = statement_timestamp() where id = p_account;
  delete from public.credential_attempts where account_id = p_account;
  return true;
end;
$$;

-- Privilege elevation requires a new activation and invalidates the previous identity.
create function public.require_password_on_promotion()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if new.role in ('admin', 'super_admin') and old.role not in ('admin', 'super_admin') then
    new.auth_user_id := null;
    new.credential_kind := null;
    new.sign_in_email := null;
  end if;
  return new;
end;
$$;

create trigger invalidate_pin_on_promotion before update of role on public.user_accounts
  for each row execute function public.require_password_on_promotion();

revoke all on function public.reserve_credential_attempt(uuid,text),
  public.issue_account_activation(uuid,uuid,text),
  public.finish_account_activation(uuid,uuid,uuid,text),
  public.require_password_on_promotion() from public, anon, authenticated;

grant execute on function public.reserve_credential_attempt(uuid,text),
  public.issue_account_activation(uuid,uuid,text),
  public.finish_account_activation(uuid,uuid,uuid,text) to service_role;

commit;
