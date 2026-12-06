-- A rubric approval is physically tied to one school; no all-schools default.
alter table public.approved_assessment_rubrics
 add column school_id uuid not null references public.schools(id);
create index approved_rubric_school_idx on public.approved_assessment_rubrics(school_id);
alter policy approved_assessment_rubric_read on public.approved_assessment_rubrics
 using (supervision_private.is_member(school_id));
alter policy criteria_read on public.assessment_criteria
 using (exists(select 1 from public.approved_assessment_rubrics r
    where r.rubric_version=assessment_criteria.rubric_version and supervision_private.is_member(r.school_id)));
alter policy assessment_insert on public.assessments with check (
 assessor_id=auth.uid() and status='draft'
 and supervision_private.assignment_role(assignment_id,'supervisor',true)
 and exists (select 1 from public.approved_assessment_rubrics r
  join public.supervision_assignments x on x.id=assessments.assignment_id
  join public.supervision_cycles c on c.id=x.cycle_id and c.school_id=r.school_id
  where r.rubric_version=assessments.rubric_version)
 and exists (select 1 from public.assessment_criteria c where c.rubric_version=assessments.rubric_version)
);
create or replace function supervision_private.lock_draft_assessment_for_score() returns trigger
language plpgsql security definer set search_path='' as $$
declare state text;
begin
 if current_user='authenticated' or (select auth.uid()) is not null then
  select a.status into state from public.assessments a where a.id=new.assessment_id and a.assessor_id=auth.uid()
   and supervision_private.assignment_role(a.assignment_id,'supervisor',true)
   and exists (select 1 from public.approved_assessment_rubrics r
    join public.supervision_assignments x on x.id=a.assignment_id
    join public.supervision_cycles c on c.id=x.cycle_id and c.school_id=r.school_id
    where r.rubric_version=a.rubric_version) for update;
  if state is distinct from 'draft' then
   raise exception 'assessment_not_draft' using errcode='42501';
  end if;
 end if;
 return new;
end $$;
create or replace function supervision_private.publish_assessment_checked(p_assessment_id uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare a public.assessments%rowtype;
begin
 if auth.uid() is null then raise exception 'assessment_access_denied' using errcode='42501'; end if;
 select * into a from public.assessments x where x.id=p_assessment_id and x.assessor_id=auth.uid() for update;
 if not found or not supervision_private.assignment_role(a.assignment_id,'supervisor',true) then
  raise exception 'assessment_access_denied' using errcode='42501';
 end if;
 if a.status<>'draft' then raise exception 'assessment_not_draft' using errcode='22023'; end if;
 if not exists(select 1 from public.approved_assessment_rubrics r
  join public.supervision_assignments x on x.id=a.assignment_id
  join public.supervision_cycles c on c.id=x.cycle_id and c.school_id=r.school_id
  where r.rubric_version=a.rubric_version) then
  raise exception 'rubric_not_approved' using errcode='22023';
 end if;
 lock table public.assessment_criteria in share mode;
 if pg_catalog.btrim(a.feedback)='' or
  not exists(select 1 from public.assessment_criteria c where c.rubric_version=a.rubric_version) or
  exists(select 1 from public.assessment_criteria c
   where c.rubric_version=a.rubric_version and not exists(
    select 1 from public.assessment_scores s where s.assessment_id=a.id and s.criterion_id=c.id and s.rubric_version=a.rubric_version))
 then raise exception 'assessment_incomplete' using errcode='22023'; end if;
 update public.assessments set status='published' where id=a.id;
 return a.id;
end $$;

-- A completed assignment is recorded explicitly by its assigned assessor.
-- Both transitions lock the same cycle row. No extra column write privileges.
create function supervision_private.complete_supervision_assignment_checked(p_assignment_id uuid) returns uuid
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
       join public.supervision_cycles c on c.id=cycle_key and c.school_id=b.school_id
       where a.assignment_id=p_assignment_id and a.assessor_id=auth.uid() and a.status='published') then
  raise exception 'submitted plan, video, reflection and approved published assessment are required' using errcode='23514';
 end if;
 update public.supervision_assignments set status='completed'
    where id=p_assignment_id and status in ('assigned','in_progress') returning id into affected;
 if affected is null then raise exception 'not permitted' using errcode='42501'; end if;
 return affected;
end $$;
revoke all on function supervision_private.complete_supervision_assignment_checked(uuid) from public,anon,authenticated;
grant execute on function supervision_private.complete_supervision_assignment_checked(uuid) to authenticated;

create function supervision_private.close_supervision_cycle_checked(p_cycle_id uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare affected uuid;
begin
 perform 1 from public.supervision_cycles c
  where c.id=p_cycle_id and c.status='active' and supervision_private.has_school_role(c.school_id,'director')
   and exists(select 1 from public.approved_assessment_rubrics r where r.school_id=c.school_id) for update;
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
revoke all on function supervision_private.close_supervision_cycle_checked(uuid) from public,anon,authenticated;
grant execute on function supervision_private.close_supervision_cycle_checked(uuid) to authenticated;

create function public.complete_supervision_assignment(p_assignment_id uuid) returns uuid
language sql security invoker set search_path='' as $$
 select supervision_private.complete_supervision_assignment_checked(p_assignment_id)
$$;
revoke all on function public.complete_supervision_assignment(uuid) from public,anon,authenticated;
grant execute on function public.complete_supervision_assignment(uuid) to authenticated;

create function public.close_supervision_cycle(p_cycle_id uuid) returns uuid
language sql security invoker set search_path='' as $$
 select supervision_private.close_supervision_cycle_checked(p_cycle_id)
$$;
revoke all on function public.close_supervision_cycle(uuid) from public,anon,authenticated;
grant execute on function public.close_supervision_cycle(uuid) to authenticated;
