-- Evaluate the candidate row directly; SELECT policy must also permit INSERT ... RETURNING.
-- The previous helper re-queries assignments by ID, which cannot see an inserted row
-- in the same statement snapshot. Keep its use for existing related-table policies.
create function supervision_private.can_read_assignment_row(cycle uuid, teacher uuid, supervisor uuid, row_status text)
returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and row_status <> 'cancelled' and exists(
 select 1 from public.supervision_cycles c
 join public.schools sc on sc.id=c.school_id
 join public.user_roles r on r.school_id=c.school_id
 where c.id=cycle and r.user_id=auth.uid() and r.active and sc.active
 and (r.role='director' or (r.role='teacher' and teacher=auth.uid())
 or (r.role='supervisor' and supervisor=auth.uid())))
$$;
revoke all on function supervision_private.can_read_assignment_row(uuid,uuid,uuid,text) from public,anon,authenticated;
grant execute on function supervision_private.can_read_assignment_row(uuid,uuid,uuid,text) to authenticated;
alter policy assignment_read on public.supervision_assignments using (
 supervision_private.can_read_assignment_row(cycle_id,teacher_id,supervisor_id,status)
);
-- Director planning, least-privilege grants. No elevated RPC or direct client role management.
grant insert(school_id,title,starts_on,ends_on) on public.supervision_cycles to authenticated;
create policy director_cycle_insert on public.supervision_cycles for insert to authenticated
with check (status='planned' and supervision_private.has_school_role(school_id,'director'));
grant insert(cycle_id,teacher_id,supervisor_id) on public.supervision_assignments to authenticated;
create policy director_assignment_insert on public.supervision_assignments for insert to authenticated
with check (
 status='assigned' and exists (
 select 1 from public.supervision_cycles c
 join public.user_roles t on t.school_id=c.school_id and t.user_id=supervision_assignments.teacher_id and t.role='teacher' and t.active
 join public.user_roles s on s.school_id=c.school_id and s.user_id=supervision_assignments.supervisor_id and s.role='supervisor' and s.active
 where c.id=supervision_assignments.cycle_id and c.status='planned' and supervision_private.has_school_role(c.school_id,'director')
 ));
grant update(status) on public.supervision_cycles to authenticated;
create policy director_activate_cycle on public.supervision_cycles for update to authenticated
using (status='planned' and supervision_private.has_school_role(school_id,'director'))
with check (status='active' and supervision_private.has_school_role(school_id,'director')
 and exists(select 1 from public.supervision_assignments a where a.cycle_id=supervision_cycles.id and a.status='assigned'));
-- Dates represent the planned schedule; current-date gating and cycle closure are separate lifecycle decisions.
-- No grant to modify school, title, dates, assignment participants, or delete rows.

-- Serialize client assignment insertion with activation; trusted fixtures/provisioning
-- keep their existing service-role path. No privileged trigger is introduced.
create function supervision_private.lock_planned_cycle_for_assignment() returns trigger
language plpgsql security invoker set search_path='' as $$
declare cycle_state text;
begin
 if current_user='authenticated' then
  select c.status into cycle_state from public.supervision_cycles c
   where c.id=new.cycle_id and supervision_private.has_school_role(c.school_id,'director')
   for update;
  if cycle_state is distinct from 'planned' then
   raise exception 'assignment requires a planned cycle in own school' using errcode='42501';
  end if;
 end if;
 return new;
end $$;
revoke all on function supervision_private.lock_planned_cycle_for_assignment() from public,anon,authenticated;
create trigger lock_planned_cycle_for_assignment before insert on public.supervision_assignments
for each row execute function supervision_private.lock_planned_cycle_for_assignment();
