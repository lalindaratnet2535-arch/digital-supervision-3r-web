-- A completed assignment is recorded explicitly by its assigned assessor.
-- Both transitions lock the same cycle row. No extra column write privileges.
create function public.complete_supervision_assignment(p_assignment_id uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare cycle_key uuid; cycle_state text; affected uuid;
begin
 if not supervision_private.assignment_role(p_assignment_id,'supervisor',true) then
  raise exception 'not permitted' using errcode='42501';
 end if;
 select a.cycle_id into cycle_key from public.supervision_assignments a where a.id=p_assignment_id;
 select c.status into cycle_state from public.supervision_cycles c where c.id=cycle_key for update;
 if cycle_state is distinct from 'active'
    or not supervision_private.assignment_role(p_assignment_id,'supervisor',true) then
  raise exception 'not permitted' using errcode='42501';
 end if;
 if not exists(select 1 from public.lesson_plans p where p.assignment_id=p_assignment_id and p.status='submitted')
    or not exists(select 1 from public.teaching_videos v where v.assignment_id=p_assignment_id and v.status='submitted')
    or not exists(select 1 from public.reflections r where r.assignment_id=p_assignment_id and r.status='submitted')
    or not exists(select 1 from public.assessments a
       join public.approved_assessment_rubrics b on b.rubric_version=a.rubric_version
       where a.assignment_id=p_assignment_id and a.assessor_id=auth.uid() and a.status='published') then
  raise exception 'submitted plan, video, reflection and approved published assessment are required' using errcode='23514';
 end if;
 update public.supervision_assignments set status='completed'
    where id=p_assignment_id and status in ('assigned','in_progress') returning id into affected;
 if affected is null then raise exception 'not permitted' using errcode='42501'; end if;
 return affected;
end $$;
revoke all on function public.complete_supervision_assignment(uuid) from public,anon,authenticated;
grant execute on function public.complete_supervision_assignment(uuid) to authenticated;

create function public.close_supervision_cycle(p_cycle_id uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare affected uuid;
begin
 perform 1 from public.supervision_cycles c
  where c.id=p_cycle_id and c.status='active' and supervision_private.has_school_role(c.school_id,'director') for update;
 if not found then raise exception 'not permitted' using errcode='42501'; end if;
 -- Cancelled rows are deliberately not ignored. A cycle must have teachers
 -- and every recorded assignment must be completed; no exception workflow.
 if not exists(select 1 from public.supervision_assignments a where a.cycle_id=p_cycle_id)
    or exists(select 1 from public.supervision_assignments a where a.cycle_id=p_cycle_id and a.status<>'completed') then
  raise exception 'all assignments must be completed' using errcode='23514';
 end if;
 update public.supervision_cycles set status='closed' where id=p_cycle_id and status='active' returning id into affected;
 if affected is null then raise exception 'not permitted' using errcode='42501'; end if;
 return affected;
end $$;
revoke all on function public.close_supervision_cycle(uuid) from public,anon,authenticated;
grant execute on function public.close_supervision_cycle(uuid) to authenticated;
