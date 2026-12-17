-- Allow the server-side Member Home lookup by group ID.
grant select (id, group_number) on public.groups to service_role;
