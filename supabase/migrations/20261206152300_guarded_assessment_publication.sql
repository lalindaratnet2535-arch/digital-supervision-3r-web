-- A director can act as supervisor only on an assignment explicitly pointing to that account.
create or replace function supervision_private.assignment_role(a uuid, wanted text, writable boolean default false) returns boolean language sql stable security definer set search_path = '' as $$
 select auth.uid() is not null and exists(
 select 1 from public.supervision_assignments x join public.supervision_cycles c on c.id=x.cycle_id
 join public.schools sc on sc.id=c.school_id join public.user_roles r on r.school_id=c.school_id
 where x.id=a and r.user_id=auth.uid() and r.active and sc.active and x.status<>'cancelled'
 and (not writable or (c.status='active' and x.status in ('assigned','in_progress')))
 and ((wanted='teacher' and r.role='teacher' and x.teacher_id=auth.uid())
 or (wanted='supervisor' and r.role in ('supervisor','director') and x.supervisor_id=auth.uid())
 or (wanted='director' and r.role='director')))
$$;
create or replace function supervision_private.validate_assignment() returns trigger language plpgsql security invoker set search_path='' as $validate$
begin
 if not exists(select 1 from public.supervision_cycles c join public.user_roles t on t.school_id=c.school_id join public.user_roles s on s.school_id=c.school_id where c.id=new.cycle_id and t.user_id=new.teacher_id and t.role='teacher' and t.active and s.user_id=new.supervisor_id and s.role in ('supervisor','director') and s.active) then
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
    and (s.role='supervisor' or (s.role='director' and s.user_id=auth.uid()))
 ));
-- Approved versions are deliberately empty until the actual rubric is reviewed.
create table public.approved_assessment_rubrics (
 rubric_version text primary key check (pg_catalog.length(pg_catalog.btrim(rubric_version)) between 1 and 80),
 approved_at timestamptz not null default now()
);
alter table public.approved_assessment_rubrics enable row level security;
revoke all on public.approved_assessment_rubrics from public,anon,authenticated;
grant select on public.approved_assessment_rubrics to authenticated;
grant select,insert on public.approved_assessment_rubrics to service_role;
create policy approved_assessment_rubric_read on public.approved_assessment_rubrics for select to authenticated
 using (exists (select 1 from public.user_roles r where r.user_id=auth.uid() and r.role in ('supervisor','director') and r.active));

-- Serialize browser score changes with publication so an edit cannot cross the boundary.
create function supervision_private.lock_draft_assessment_for_score() returns trigger
language plpgsql security definer set search_path='' as $$
declare state text;
begin
 if auth.role()='authenticated' then
  select a.status into state from public.assessments a where a.id=new.assessment_id and a.assessor_id=auth.uid()
   and supervision_private.assignment_role(a.assignment_id,'supervisor',true) for update;
  if state is distinct from 'draft' then
   raise exception 'assessment_not_draft' using errcode='42501';
  end if;
 end if;
 return new;
end $$;
revoke all on function supervision_private.lock_draft_assessment_for_score() from public,anon,authenticated;
create trigger lock_draft_assessment_for_score before insert or update on public.assessment_scores
 for each row execute function supervision_private.lock_draft_assessment_for_score();

create function supervision_private.publish_assessment_checked(p_assessment_id uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare a public.assessments%rowtype;
begin
 if auth.uid() is null then raise exception 'assessment_access_denied' using errcode='42501'; end if;
 select * into a from public.assessments x where x.id=p_assessment_id and x.assessor_id=auth.uid() for update;
 if not found or not supervision_private.assignment_role(a.assignment_id,'supervisor',true) then
  raise exception 'assessment_access_denied' using errcode='42501';
 end if;
 if a.status<>'draft' then raise exception 'assessment_not_draft' using errcode='22023'; end if;
 if not exists(select 1 from public.approved_assessment_rubrics r where r.rubric_version=a.rubric_version) then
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
revoke all on function supervision_private.publish_assessment_checked(uuid) from public,anon,authenticated;
grant execute on function supervision_private.publish_assessment_checked(uuid) to authenticated;
create function public.publish_assessment(p_assessment_id uuid) returns uuid
language sql security invoker set search_path='' as $$
 select supervision_private.publish_assessment_checked(p_assessment_id)
$$;
revoke all on function public.publish_assessment(uuid) from public,anon,authenticated;
grant execute on function public.publish_assessment(uuid) to authenticated;
