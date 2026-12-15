-- Remove or restore application access without deleting identities or school evidence.
-- A role or school cannot be changed after the account participates in a supervision assignment.
create function supervision_private.manage_school_account_access(
 p_user_id uuid, p_action text, p_school_id uuid, p_role text
) returns uuid language plpgsql security definer set search_path='' as $fn$
declare
 current_role public.user_roles%rowtype;
begin
 if not supervision_private.is_admin() or p_user_id is null or p_user_id=auth.uid() then
  raise exception using errcode='42501', message='Only an administrator may manage another school account';
 end if;
 if p_action is null or p_action not in ('disable','assign') then
  raise exception using errcode='22023', message='Invalid access action';
 end if;

 -- Serialize role changes with assignment inserts, which validate against the current role.
 if p_action='assign' then
  lock table public.supervision_assignments in share row exclusive mode;
 end if;

 select * into current_role from public.user_roles where user_id=p_user_id for update;
 if not found or current_role.role not in ('teacher','supervisor','director') then
  raise exception using errcode='42501', message='Only school accounts may be managed';
 end if;
 if p_action='disable' then
  update public.user_roles set active=false where id=current_role.id;
  return p_user_id;
 end if;

 if p_school_id is null or p_role is null or p_role not in ('teacher','supervisor','director')
    or not exists(select 1 from public.schools where id=p_school_id and active) then
  raise exception using errcode='22023', message='Choose an active school and a school role';
 end if;
 if (p_school_id<>current_role.school_id or p_role<>current_role.role)
    and exists(select 1 from public.supervision_assignments where teacher_id=p_user_id or supervisor_id=p_user_id) then
  raise exception using errcode='23514', message='Existing supervision history prevents changing school or role';
 end if;
 update public.user_roles
 set school_id=p_school_id, role=p_role, active=true,
     supervisor_position=case when p_role='supervisor' and p_role=current_role.role
                               and p_school_id=current_role.school_id then current_role.supervisor_position else null end
 where id=current_role.id;
 return p_user_id;
end;
$fn$;
revoke all on function supervision_private.manage_school_account_access(uuid,text,uuid,text) from public, anon, authenticated;
grant execute on function supervision_private.manage_school_account_access(uuid,text,uuid,text) to authenticated;

create function public.manage_school_account_access(p_user_id uuid,p_action text,p_school_id uuid default null,p_role text default null)
returns uuid language sql security invoker set search_path='' as $fn$
 select supervision_private.manage_school_account_access(p_user_id,p_action,p_school_id,p_role)
$fn$;
revoke all on function public.manage_school_account_access(uuid,text,uuid,text) from public, anon, authenticated;
grant execute on function public.manage_school_account_access(uuid,text,uuid,text) to authenticated;
