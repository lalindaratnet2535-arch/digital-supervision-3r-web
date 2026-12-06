-- Admin onboarding and reflection-only submission. Staged for isolated testing.
-- No Auth password access, no new administrator creation or changes to existing roles.
grant insert(name) on public.schools to authenticated;
create policy admin_create_school on public.schools for insert to authenticated
with check(supervision_private.is_admin() and active);
grant insert(id,display_name) on public.profiles to authenticated;
create policy admin_create_profile on public.profiles for insert to authenticated
with check(supervision_private.is_admin());
grant insert(user_id,school_id,role) on public.user_roles to authenticated;
create policy admin_assign_school_role on public.user_roles for insert to authenticated
with check(supervision_private.is_admin() and active and role in ('director','supervisor','teacher')
 and exists(select 1 from public.schools s where s.id=user_roles.school_id and s.active));
-- Atomic invoker RPC; underlying column privileges, FK, unique constraint and RLS still apply.
create function public.link_school_account(p_user_id uuid,p_display_name text,p_school_id uuid,p_role text)
returns uuid language plpgsql security invoker set search_path='' as $$
begin
 if not supervision_private.is_admin() or p_role is null or p_role not in ('director','supervisor','teacher')
 or p_user_id is null or p_school_id is null or p_display_name is null
 or length(btrim(p_display_name)) not between 1 and 150 then
  raise exception 'account onboarding denied' using errcode='42501';
 end if;
 if exists(select 1 from public.user_roles where user_id=p_user_id) then
  raise exception 'account already assigned' using errcode='23505';
 end if;
 insert into public.profiles(id,display_name) values(p_user_id,btrim(p_display_name))
 on conflict(id) do nothing;
 insert into public.user_roles(user_id,school_id,role) values(p_user_id,p_school_id,p_role);
 return p_user_id;
end $$;
revoke all on function public.link_school_account(uuid,text,uuid,text) from public,anon,authenticated;
grant execute on function public.link_school_account(uuid,text,uuid,text) to authenticated;
-- Text reflection only; file submission remains locked. Existing draft-body edit allowed.
grant update(status) on public.reflections to authenticated;
create policy reflection_submit on public.reflections for update to authenticated
using(status='draft' and supervision_private.assignment_role(assignment_id,'teacher',true))
with check(status='submitted' and supervision_private.assignment_role(assignment_id,'teacher',true));
