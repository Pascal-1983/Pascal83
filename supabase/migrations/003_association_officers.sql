create table if not exists public.association_officers (
 id uuid primary key default gen_random_uuid(),
 office text not null unique check(office in ('president','secretary','treasurer')),
 full_name text not null,
 mobile_number text,
 updated_by uuid references public.user_accounts(id),
 updated_at timestamptz not null default now()
);
alter table public.association_officers enable row level security;
drop policy if exists officers_read on public.association_officers;
drop policy if exists officers_super_write on public.association_officers;
create policy officers_read on public.association_officers for select to authenticated using(true);
create policy officers_super_write on public.association_officers for all to authenticated using(public.current_role()='super_admin') with check(public.current_role()='super_admin');
