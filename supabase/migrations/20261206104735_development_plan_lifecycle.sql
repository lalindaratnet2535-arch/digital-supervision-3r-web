-- IDP: assignment-scoped forward-only lifecycle; existing SELECT policy retained.
grant insert(assignment_id,goal,target_date) on public.development_plans to authenticated;
create policy development_create on public.development_plans for insert to authenticated
with check(status='planned' and target_date is not null and supervision_private.assignment_role(assignment_id,'supervisor',true));
grant update(status) on public.development_plans to authenticated;
create policy development_teacher_start on public.development_plans for update to authenticated
using(status='planned' and supervision_private.assignment_role(assignment_id,'teacher',true))
with check(status='in_progress' and supervision_private.assignment_role(assignment_id,'teacher',true));
create policy development_supervisor_complete on public.development_plans for update to authenticated
using(status='in_progress' and supervision_private.assignment_role(assignment_id,'supervisor',true))
with check(status='completed' and supervision_private.assignment_role(assignment_id,'supervisor',true));
-- No grants for goal/date/assignment edits, deletion or reopening.
