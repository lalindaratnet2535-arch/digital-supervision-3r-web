
-- Existing Auth provisioning stays unchanged. This field activates delegation only after a human admin selects a position.
alter table public.user_roles add column supervisor_position text
 check (supervisor_position is null or (role='supervisor' and supervisor_position in ('academic_head','subject_head')));
grant update(supervisor_position) on public.user_roles to authenticated;
create policy admin_set_supervisor_position on public.user_roles for update to authenticated
 using (role='supervisor' and active and supervision_private.is_admin())
 with check (role='supervisor' and active and supervision_private.is_admin());

create or replace function supervision_private.assignment_role(a uuid, wanted text, writable boolean default false) returns boolean language sql stable security definer set search_path = '' as $$
 select auth.uid() is not null and exists(
 select 1 from public.supervision_assignments x join public.supervision_cycles c on c.id=x.cycle_id
 join public.schools sc on sc.id=c.school_id join public.user_roles r on r.school_id=c.school_id
 where x.id=a and r.user_id=auth.uid() and r.active and sc.active and x.status<>'cancelled'
 and (not writable or (c.status='active' and x.status in ('assigned','in_progress')))
 and ((wanted='teacher' and r.role='teacher' and x.teacher_id=auth.uid())
 or (wanted='supervisor' and (r.role='director' or (r.role='supervisor' and r.supervisor_position is not null)) and x.supervisor_id=auth.uid())
 or (wanted='director' and r.role='director')))
$$;
create or replace function supervision_private.validate_assignment() returns trigger language plpgsql security invoker set search_path='' as $validate$
begin
 if not exists(select 1 from public.supervision_cycles c join public.user_roles t on t.school_id=c.school_id join public.user_roles s on s.school_id=c.school_id where c.id=new.cycle_id and t.user_id=new.teacher_id and t.role='teacher' and t.active and s.user_id=new.supervisor_id and (s.role='director' or (s.role='supervisor' and s.supervisor_position is not null)) and s.active) then
 raise exception 'assignment must match active teacher and eligible supervisor in cycle school';
 end if;
 return new;
end $validate$;
-- The client insert policy still permits assigning a director only to their own account.
alter policy director_assignment_insert on public.supervision_assignments
 with check (
 status='assigned' and exists (
  select 1 from public.supervision_cycles c
  join public.user_roles t on t.school_id=c.school_id and t.user_id=supervision_assignments.teacher_id and t.role='teacher' and t.active
  join public.user_roles s on s.school_id=c.school_id and s.user_id=supervision_assignments.supervisor_id and s.active
  where c.id=supervision_assignments.cycle_id and c.status='planned'
    and supervision_private.has_school_role(c.school_id,'director')
    and ((s.role='supervisor' and s.supervisor_position is not null) or (s.role='director' and s.user_id=auth.uid()))
 ));
create or replace function supervision_private.can_read_assignment_row(cycle uuid, teacher uuid, supervisor uuid, row_status text)
returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and row_status <> 'cancelled' and exists(
 select 1 from public.supervision_cycles c
 join public.schools sc on sc.id=c.school_id
 join public.user_roles r on r.school_id=c.school_id
 where c.id=cycle and r.user_id=auth.uid() and r.active and sc.active
 and (r.role='director' or (r.role='teacher' and teacher=auth.uid())
 or (r.role='supervisor' and r.supervisor_position is not null and supervisor=auth.uid())))
$$;
create or replace function supervision_private.notify_cycle_activation() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 insert into public.notifications(recipient_id,assignment_id,title,event_key)
 select p.user_id,a.id,'เปิดรอบการนิเทศที่คุณได้รับมอบหมายแล้ว','cycle_activated'
 from public.supervision_assignments a
 join public.schools sc on sc.id=new.school_id and sc.active
 cross join lateral (values (a.teacher_id,true),(a.supervisor_id,false)) p(user_id,is_teacher)
 where a.cycle_id=new.id and a.status='assigned' and exists (
  select 1 from public.user_roles ur
  where ur.user_id=p.user_id and ur.school_id=new.school_id and ur.active
    and ((p.is_teacher and ur.role='teacher')
       or (not p.is_teacher and (ur.role='director' or (ur.role='supervisor' and ur.supervisor_position is not null))))
 )
 on conflict (recipient_id,assignment_id,event_key) where event_key is not null do nothing;
 return new;
end $$;
