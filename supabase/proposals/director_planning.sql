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
