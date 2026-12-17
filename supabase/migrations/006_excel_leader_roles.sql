begin;

-- Upgrade the Excel importer without changing any existing roster data.
create or replace function public.import_pascal83_data(p_rows jsonb,p_file_name text,p_replace boolean,p_actor uuid)
returns jsonb language plpgsql security definer set search_path=public as $$
declare r jsonb; gid uuid; lid uuid; aid uuid; removed int:=0; imported int:=0; unique_members int; leader_total int; group_total int;
begin
 if not exists(select 1 from user_accounts where id=p_actor and role='super_admin' and account_status='active') then raise exception 'Super Admin authorization required'; end if;
 if jsonb_array_length(p_rows)=0 or jsonb_array_length(p_rows)>5000 then raise exception 'Invalid import size'; end if;
 if p_replace then
  insert into data_backups(created_by,reason,snapshot) values(p_actor,'Full Excel replacement',jsonb_build_object('members',(select coalesce(jsonb_agg(m),'[]') from members m),'leaders',(select coalesce(jsonb_agg(l),'[]') from leaders l),'groups',(select coalesce(jsonb_agg(g),'[]') from groups g),'leader_groups',(select coalesce(jsonb_agg(lg),'[]') from leader_groups lg)));
  select count(*) into removed from members; delete from members; delete from leader_groups; delete from leaders; delete from groups; delete from user_accounts where role<>'super_admin';
 end if;
 -- Accounts are created only for mobile numbers unique within the member data. Duplicates remain preserved but unlinked for admin review.
 create temporary table import_mobile_counts on commit drop as select x->>'Mobile Number' mobile,count(*) n from jsonb_array_elements(p_rows) x group by 1;
 for r in select * from jsonb_array_elements(p_rows) loop
  insert into groups(group_number,sort_order) values(r->>'Group',case when (r->>'Group')~'^\d+$' then (r->>'Group')::int else 9999 end) on conflict(group_number) do update set updated_at=now() returning id into gid;
  lid:=null;
  if lower(trim(r->>'Leader Name'))<>'not assigned' then
   insert into user_accounts(mobile_number,role,display_name) values(r->>'Leader Mobile Number','leader',r->>'Leader Name') on conflict(mobile_number) do update set
      role = case when user_accounts.role = 'member' then 'leader'::user_role else user_accounts.role end,
      display_name = case when user_accounts.role in ('member', 'leader') then excluded.display_name else user_accounts.display_name end
    returning id into aid;
   insert into leaders(leader_name,mobile_number,account_id) values(r->>'Leader Name',r->>'Leader Mobile Number',aid) on conflict(mobile_number) do update set leader_name=excluded.leader_name,account_id=excluded.account_id,updated_at=now() returning id into lid;
   insert into leader_groups(leader_id,group_id) values(lid,gid) on conflict do nothing;
  end if;
  aid:=null;
  if (select n from import_mobile_counts where mobile=r->>'Mobile Number')=1 then insert into user_accounts(mobile_number,role,display_name) values(r->>'Mobile Number','member',r->>'Member Name') on conflict(mobile_number) do update set
      display_name = case when user_accounts.role = 'member' then excluded.display_name else user_accounts.display_name end
    returning id into aid; end if;
  insert into members(excel_id,member_name,mobile_number,group_id,leader_id,account_id,assignment_status) values(r->>'Id',r->>'Member Name',r->>'Mobile Number',gid,lid,aid,case when lid is null then 'unassigned'::assignment_state else 'assigned'::assignment_state end)
  on conflict(excel_id) do update set member_name=excluded.member_name,mobile_number=excluded.mobile_number,group_id=excluded.group_id,leader_id=excluded.leader_id,account_id=excluded.account_id,assignment_status=excluded.assignment_status,updated_at=now();
  imported:=imported+1;
 end loop;
 select count(*) into unique_members from members;select count(*) into leader_total from leaders;select count(*) into group_total from groups;
 insert into import_history(file_name,imported_by,mode,records_imported,records_removed,import_status,report) values(p_file_name,p_actor,case when p_replace then 'replace' else 'merge' end,imported,removed,'completed',jsonb_build_object('members',unique_members,'leaders',leader_total,'groups',group_total));
 insert into audit_logs(user_id,action,entity_type,details) values(p_actor,case when p_replace then 'complete_data_replaced' else 'excel_imported' end,'import',jsonb_build_object('file',p_file_name,'rows',imported,'removed',removed));
 return jsonb_build_object('members',unique_members,'leaders',leader_total,'groups',group_total,'removed',removed);
exception when others then raise;
end$$;
revoke all on function public.import_pascal83_data(jsonb,text,boolean,uuid) from public, anon, authenticated;
grant execute on function public.import_pascal83_data(jsonb,text,boolean,uuid) to service_role;

commit;
