-- Phase 2 initial schema. No real data, credentials or seed accounts.
-- All client access is fail-closed. Lifecycle transitions and provisioning require a trusted backend.
create schema supervision_private;
revoke all on schema supervision_private from public, anon, authenticated;
grant usage on schema supervision_private to authenticated;
create table public.schools (id uuid primary key default gen_random_uuid(), name text not null check (length(btrim(name)) between 1 and 200), active boolean not null default true, created_at timestamptz not null default now());
alter table public.schools enable row level security;
revoke all on public.schools from public, anon, authenticated;
grant select on public.schools to authenticated;
grant select, insert, update, delete on public.schools to service_role;
create table public.profiles (id uuid primary key references auth.users(id) on delete restrict, display_name text not null check (length(btrim(display_name)) between 1 and 150), created_at timestamptz not null default now());
alter table public.profiles enable row level security;
revoke all on public.profiles from public, anon, authenticated;
grant select on public.profiles to authenticated;
grant select, insert, update, delete on public.profiles to service_role;
create table public.user_roles (id uuid primary key default gen_random_uuid(), user_id uuid not null unique references public.profiles(id), school_id uuid references public.schools(id), role text not null check (role in ('admin','director','supervisor','teacher')), active boolean not null default true, created_at timestamptz not null default now(), check ((role='admin' and school_id is null) or (role<>'admin' and school_id is not null)));
alter table public.user_roles enable row level security;
revoke all on public.user_roles from public, anon, authenticated;
grant select on public.user_roles to authenticated;
grant select, insert, update, delete on public.user_roles to service_role;
create table public.supervision_cycles (id uuid primary key default gen_random_uuid(), school_id uuid not null references public.schools(id), title text not null check (length(btrim(title)) between 1 and 200), starts_on date not null, ends_on date not null, status text not null default 'planned' check (status in ('planned','active','closed')), created_at timestamptz not null default now(), check (ends_on>=starts_on));
alter table public.supervision_cycles enable row level security;
revoke all on public.supervision_cycles from public, anon, authenticated;
grant select on public.supervision_cycles to authenticated;
grant select, insert, update, delete on public.supervision_cycles to service_role;
create table public.supervision_assignments (id uuid primary key default gen_random_uuid(), cycle_id uuid not null references public.supervision_cycles(id), teacher_id uuid not null references public.profiles(id), supervisor_id uuid not null references public.profiles(id), status text not null default 'assigned' check (status in ('assigned','in_progress','completed','cancelled')), created_at timestamptz not null default now(), check (teacher_id<>supervisor_id), unique(cycle_id,teacher_id,supervisor_id));
alter table public.supervision_assignments enable row level security;
revoke all on public.supervision_assignments from public, anon, authenticated;
grant select on public.supervision_assignments to authenticated;
grant select, insert, update, delete on public.supervision_assignments to service_role;
create table public.lesson_plans (id uuid primary key default gen_random_uuid(), assignment_id uuid not null references public.supervision_assignments(id), title text not null check (length(btrim(title)) between 1 and 200), notes text not null default '' check (length(notes)<=10000), status text not null default 'draft' check (status in ('draft','submitted')), object_path text generated always as (assignment_id::text || '/' || id::text || '.pdf') stored unique, created_at timestamptz not null default now());
alter table public.lesson_plans enable row level security;
revoke all on public.lesson_plans from public, anon, authenticated;
grant select on public.lesson_plans to authenticated;
grant select, insert, update, delete on public.lesson_plans to service_role;
create table public.teaching_videos (id uuid primary key default gen_random_uuid(), assignment_id uuid not null references public.supervision_assignments(id), title text not null check (length(btrim(title)) between 1 and 200), duration_seconds integer not null check (duration_seconds between 1 and 86400), status text not null default 'draft' check (status in ('draft','submitted')), object_path text generated always as (assignment_id::text || '/' || id::text || '.mp4') stored unique, created_at timestamptz not null default now());
alter table public.teaching_videos enable row level security;
revoke all on public.teaching_videos from public, anon, authenticated;
grant select on public.teaching_videos to authenticated;
grant select, insert, update, delete on public.teaching_videos to service_role;
create table public.video_comments (id uuid primary key default gen_random_uuid(), video_id uuid not null references public.teaching_videos(id), author_id uuid not null default auth.uid() references public.profiles(id), at_seconds integer not null check (at_seconds>=0), body text not null check (length(btrim(body)) between 1 and 10000), created_at timestamptz not null default now());
alter table public.video_comments enable row level security;
revoke all on public.video_comments from public, anon, authenticated;
grant select on public.video_comments to authenticated;
grant select, insert, update, delete on public.video_comments to service_role;
create table public.assessment_criteria (id uuid primary key default gen_random_uuid(), rubric_version text not null check (length(btrim(rubric_version)) between 1 and 80), code text not null, label text not null, description text not null default '', unique(rubric_version,code), unique(id,rubric_version), created_at timestamptz not null default now());
alter table public.assessment_criteria enable row level security;
revoke all on public.assessment_criteria from public, anon, authenticated;
grant select on public.assessment_criteria to authenticated;
grant select, insert, update, delete on public.assessment_criteria to service_role;
create table public.assessments (id uuid primary key default gen_random_uuid(), assignment_id uuid not null references public.supervision_assignments(id), assessor_id uuid not null default auth.uid() references public.profiles(id), rubric_version text not null, status text not null default 'draft' check (status in ('draft','published')), feedback text not null default '' check (length(feedback)<=10000), created_at timestamptz not null default now(), unique(id,rubric_version));
alter table public.assessments enable row level security;
revoke all on public.assessments from public, anon, authenticated;
grant select on public.assessments to authenticated;
grant select, insert, update, delete on public.assessments to service_role;
create table public.assessment_scores (id uuid primary key default gen_random_uuid(), assessment_id uuid not null, criterion_id uuid not null, rubric_version text not null, score smallint not null check (score between 1 and 5), comment text not null default '' check (length(comment)<=10000), created_at timestamptz not null default now(), foreign key(assessment_id,rubric_version) references public.assessments(id,rubric_version), foreign key(criterion_id,rubric_version) references public.assessment_criteria(id,rubric_version), unique(assessment_id,criterion_id));
alter table public.assessment_scores enable row level security;
revoke all on public.assessment_scores from public, anon, authenticated;
grant select on public.assessment_scores to authenticated;
grant select, insert, update, delete on public.assessment_scores to service_role;
create table public.reflections (id uuid primary key default gen_random_uuid(), assignment_id uuid not null references public.supervision_assignments(id), body text not null check (length(btrim(body)) between 1 and 20000), status text not null default 'draft' check (status in ('draft','submitted')), created_at timestamptz not null default now());
alter table public.reflections enable row level security;
revoke all on public.reflections from public, anon, authenticated;
grant select on public.reflections to authenticated;
grant select, insert, update, delete on public.reflections to service_role;
create table public.development_plans (id uuid primary key default gen_random_uuid(), assignment_id uuid not null references public.supervision_assignments(id), goal text not null check (length(btrim(goal)) between 1 and 10000), target_date date, status text not null default 'planned' check (status in ('planned','in_progress','completed')), created_at timestamptz not null default now());
alter table public.development_plans enable row level security;
revoke all on public.development_plans from public, anon, authenticated;
grant select on public.development_plans to authenticated;
grant select, insert, update, delete on public.development_plans to service_role;
create table public.messages (id uuid primary key default gen_random_uuid(), assignment_id uuid not null references public.supervision_assignments(id), sender_id uuid not null default auth.uid() references public.profiles(id), body text not null check (length(btrim(body)) between 1 and 10000), created_at timestamptz not null default now());
alter table public.messages enable row level security;
revoke all on public.messages from public, anon, authenticated;
grant select on public.messages to authenticated;
grant select, insert, update, delete on public.messages to service_role;
create table public.notifications (id uuid primary key default gen_random_uuid(), recipient_id uuid not null references public.profiles(id), assignment_id uuid references public.supervision_assignments(id), title text not null check (length(btrim(title)) between 1 and 200), read_at timestamptz, created_at timestamptz not null default now());
alter table public.notifications enable row level security;
revoke all on public.notifications from public, anon, authenticated;
grant select on public.notifications to authenticated;
grant select, insert, update, delete on public.notifications to service_role;
create table public.audit_logs (id uuid primary key default gen_random_uuid(), actor_id uuid, entity_table text not null, entity_id uuid not null, action text not null check (action in ('INSERT','UPDATE','DELETE')), created_at timestamptz not null default now());
alter table public.audit_logs enable row level security;
revoke all on public.audit_logs from public, anon, authenticated;
grant select on public.audit_logs to authenticated;
grant select, insert, update, delete on public.audit_logs to service_role;

-- Internal boolean helpers. Non-exposed schema, fixed search_path, caller identity only.
create function supervision_private.is_admin() returns boolean language sql stable security definer set search_path = '' as $$
 select auth.uid() is not null and exists(select 1 from public.user_roles r where r.user_id=auth.uid() and r.active and r.role='admin')
$$;
create function supervision_private.has_school_role(s uuid, wanted text) returns boolean language sql stable security definer set search_path = '' as $$
 select auth.uid() is not null and exists(select 1 from public.user_roles r join public.schools sc on sc.id=r.school_id where r.user_id=auth.uid() and r.active and sc.active and r.school_id=s and r.role=wanted)
$$;
create function supervision_private.is_member(s uuid) returns boolean language sql stable security definer set search_path = '' as $$
 select auth.uid() is not null and exists(select 1 from public.user_roles r join public.schools sc on sc.id=r.school_id where r.user_id=auth.uid() and r.active and sc.active and r.school_id=s)
$$;
create function supervision_private.assignment_role(a uuid, wanted text, writable boolean default false) returns boolean language sql stable security definer set search_path = '' as $$
 select auth.uid() is not null and exists(
 select 1 from public.supervision_assignments x join public.supervision_cycles c on c.id=x.cycle_id
 join public.schools sc on sc.id=c.school_id join public.user_roles r on r.school_id=c.school_id
 where x.id=a and r.user_id=auth.uid() and r.active and sc.active and x.status<>'cancelled'
 and (not writable or (c.status='active' and x.status in ('assigned','in_progress')))
 and ((wanted='teacher' and r.role='teacher' and x.teacher_id=auth.uid())
 or (wanted='supervisor' and r.role='supervisor' and x.supervisor_id=auth.uid())
 or (wanted='director' and r.role='director')))
$$;
create function supervision_private.can_read_assignment(a uuid) returns boolean language sql stable security invoker set search_path='' as $$
 select supervision_private.assignment_role(a,'teacher') or supervision_private.assignment_role(a,'supervisor') or supervision_private.assignment_role(a,'director')
$$;
create function supervision_private.can_read_profile(u uuid) returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and (u=auth.uid() or supervision_private.is_admin()
 or exists(select 1 from public.user_roles r where r.user_id=u and supervision_private.has_school_role(r.school_id,'director'))
 or exists(select 1 from public.supervision_assignments a where
 (a.teacher_id=u and supervision_private.assignment_role(a.id,'supervisor'))
 or (a.supervisor_id=u and supervision_private.assignment_role(a.id,'teacher'))))
$$;
revoke all on all functions in schema supervision_private from public, anon, authenticated;
grant execute on function supervision_private.is_admin(), supervision_private.has_school_role(uuid,text), supervision_private.is_member(uuid), supervision_private.assignment_role(uuid,text,boolean), supervision_private.can_read_assignment(uuid), supervision_private.can_read_profile(uuid) to authenticated;

-- Identity and planning: trusted provisioning/assignment writes only.
create policy school_read on public.schools for select to authenticated using (supervision_private.is_admin() or supervision_private.is_member(id));
create policy profile_read on public.profiles for select to authenticated using (supervision_private.can_read_profile(id));
grant update(display_name) on public.profiles to authenticated;
create policy profile_edit on public.profiles for update to authenticated using(id=auth.uid()) with check(id=auth.uid());
create policy role_read on public.user_roles for select to authenticated using(user_id=auth.uid() or supervision_private.is_admin() or supervision_private.has_school_role(school_id,'director'));
create policy cycle_read on public.supervision_cycles for select to authenticated using(supervision_private.has_school_role(school_id,'director') or exists(select 1 from public.supervision_assignments a where a.cycle_id=supervision_cycles.id and (supervision_private.assignment_role(a.id,'teacher') or supervision_private.assignment_role(a.id,'supervisor'))));
create policy assignment_read on public.supervision_assignments for select to authenticated using(supervision_private.can_read_assignment(id));
create policy lesson_plans_read on public.lesson_plans for select to authenticated using(supervision_private.assignment_role(assignment_id,'teacher') or (status='submitted' and (supervision_private.assignment_role(assignment_id,'supervisor') or supervision_private.assignment_role(assignment_id,'director'))));
grant insert(assignment_id,title,notes), update(title,notes) on public.lesson_plans to authenticated;
create policy lesson_plans_insert on public.lesson_plans for insert to authenticated with check(status='draft' and supervision_private.assignment_role(assignment_id,'teacher',true));
create policy lesson_plans_update on public.lesson_plans for update to authenticated using(status='draft' and supervision_private.assignment_role(assignment_id,'teacher',true)) with check(status='draft' and supervision_private.assignment_role(assignment_id,'teacher',true));
create policy teaching_videos_read on public.teaching_videos for select to authenticated using(supervision_private.assignment_role(assignment_id,'teacher') or (status='submitted' and (supervision_private.assignment_role(assignment_id,'supervisor') or supervision_private.assignment_role(assignment_id,'director'))));
grant insert(assignment_id,title,duration_seconds), update(title,duration_seconds) on public.teaching_videos to authenticated;
create policy teaching_videos_insert on public.teaching_videos for insert to authenticated with check(status='draft' and supervision_private.assignment_role(assignment_id,'teacher',true));
create policy teaching_videos_update on public.teaching_videos for update to authenticated using(status='draft' and supervision_private.assignment_role(assignment_id,'teacher',true)) with check(status='draft' and supervision_private.assignment_role(assignment_id,'teacher',true));
create policy reflections_read on public.reflections for select to authenticated using(supervision_private.assignment_role(assignment_id,'teacher') or (status='submitted' and (supervision_private.assignment_role(assignment_id,'supervisor') or supervision_private.assignment_role(assignment_id,'director'))));
grant insert(assignment_id,body), update(body) on public.reflections to authenticated;
create policy reflections_insert on public.reflections for insert to authenticated with check(status='draft' and supervision_private.assignment_role(assignment_id,'teacher',true));
create policy reflections_update on public.reflections for update to authenticated using(status='draft' and supervision_private.assignment_role(assignment_id,'teacher',true)) with check(status='draft' and supervision_private.assignment_role(assignment_id,'teacher',true));

-- Time-coded feedback: no direct deletion or author spoofing.
create policy video_comments_read on public.video_comments for select to authenticated using(exists(select 1 from public.teaching_videos v where v.id=video_id and v.status='submitted'));
grant insert(video_id,at_seconds,body) on public.video_comments to authenticated;
create policy video_comments_insert on public.video_comments for insert to authenticated with check(author_id=auth.uid() and exists(select 1 from public.teaching_videos v where v.id=video_id and v.status='submitted' and at_seconds<=v.duration_seconds and (supervision_private.assignment_role(v.assignment_id,'teacher',true) or supervision_private.assignment_role(v.assignment_id,'supervisor',true))));
-- Versioned assessment; publication requires server-side completeness validation.
create policy criteria_read on public.assessment_criteria for select to authenticated using(exists(select 1 from public.user_roles r where r.user_id=auth.uid() and r.active));
create policy assessment_read on public.assessments for select to authenticated using((assessor_id=auth.uid() and supervision_private.assignment_role(assignment_id,'supervisor')) or (status='published' and supervision_private.can_read_assignment(assignment_id)));
grant insert(assignment_id,rubric_version,feedback), update(feedback) on public.assessments to authenticated;
create policy assessment_insert on public.assessments for insert to authenticated with check(assessor_id=auth.uid() and status='draft' and supervision_private.assignment_role(assignment_id,'supervisor',true) and exists(select 1 from public.assessment_criteria c where c.rubric_version=assessments.rubric_version));
create policy assessment_update on public.assessments for update to authenticated using(status='draft' and assessor_id=auth.uid() and supervision_private.assignment_role(assignment_id,'supervisor',true)) with check(status='draft' and assessor_id=auth.uid() and supervision_private.assignment_role(assignment_id,'supervisor',true));
create policy score_read on public.assessment_scores for select to authenticated using(exists(select 1 from public.assessments a where a.id=assessment_id));
grant insert(assessment_id,criterion_id,rubric_version,score,comment), update(score,comment) on public.assessment_scores to authenticated;
create policy score_insert on public.assessment_scores for insert to authenticated with check(exists(select 1 from public.assessments a where a.id=assessment_id and a.status='draft' and a.assessor_id=auth.uid() and supervision_private.assignment_role(a.assignment_id,'supervisor',true)));
create policy score_update on public.assessment_scores for update to authenticated using(exists(select 1 from public.assessments a where a.id=assessment_id and a.status='draft' and a.assessor_id=auth.uid() and supervision_private.assignment_role(a.assignment_id,'supervisor',true))) with check(exists(select 1 from public.assessments a where a.id=assessment_id and a.status='draft' and a.assessor_id=auth.uid() and supervision_private.assignment_role(a.assignment_id,'supervisor',true)));
create policy development_read on public.development_plans for select to authenticated using(supervision_private.can_read_assignment(assignment_id));
-- Private teacher/supervisor messages; director/admin cannot browse conversation content.
create policy message_read on public.messages for select to authenticated using(supervision_private.assignment_role(assignment_id,'teacher') or supervision_private.assignment_role(assignment_id,'supervisor'));
grant insert(assignment_id,body) on public.messages to authenticated;
create policy message_insert on public.messages for insert to authenticated with check(sender_id=auth.uid() and (supervision_private.assignment_role(assignment_id,'teacher',true) or supervision_private.assignment_role(assignment_id,'supervisor',true)));
create policy notification_read on public.notifications for select to authenticated using(recipient_id=auth.uid() and exists(select 1 from public.user_roles r where r.user_id=auth.uid() and r.active) and (assignment_id is null or supervision_private.can_read_assignment(assignment_id)));
grant update(read_at) on public.notifications to authenticated;
create policy notification_update on public.notifications for update to authenticated using(recipient_id=auth.uid() and exists(select 1 from public.user_roles r where r.user_id=auth.uid() and r.active) and (assignment_id is null or supervision_private.can_read_assignment(assignment_id))) with check(recipient_id=auth.uid() and exists(select 1 from public.user_roles r where r.user_id=auth.uid() and r.active) and (assignment_id is null or supervision_private.can_read_assignment(assignment_id)));
create policy audit_read on public.audit_logs for select to authenticated using(supervision_private.is_admin());
-- No client INSERT/UPDATE/DELETE on roles, schools, assignments, criteria, development plans, audit or notification creation.
-- Integrity guard: trusted assignment provisioning must use roles belonging to cycle school.
create function supervision_private.validate_assignment() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if not exists(select 1 from public.supervision_cycles c join public.user_roles t on t.school_id=c.school_id join public.user_roles s on s.school_id=c.school_id where c.id=new.cycle_id and t.user_id=new.teacher_id and t.role='teacher' and t.active and s.user_id=new.supervisor_id and s.role='supervisor' and s.active) then
 raise exception 'assignment must match active teacher/supervisor in cycle school';
 end if;
 return new;
end $$;
revoke all on function supervision_private.validate_assignment() from public,anon,authenticated;
create trigger validate_assignment before insert or update of cycle_id,teacher_id,supervisor_id on public.supervision_assignments for each row execute function supervision_private.validate_assignment();
-- Audit metadata only, no row contents, no passwords, no student information.
create function supervision_private.audit_change() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.audit_logs(actor_id,entity_table,entity_id,action) values(auth.uid(),tg_table_name,case when tg_op='DELETE' then old.id else new.id end,tg_op);
 if tg_op='DELETE' then return old; end if; return new;
end $$;
revoke all on function supervision_private.audit_change() from public,anon,authenticated;
create trigger audit_schools after insert or update or delete on public.schools for each row execute function supervision_private.audit_change();
create trigger audit_profiles after insert or update or delete on public.profiles for each row execute function supervision_private.audit_change();
create trigger audit_user_roles after insert or update or delete on public.user_roles for each row execute function supervision_private.audit_change();
create trigger audit_supervision_cycles after insert or update or delete on public.supervision_cycles for each row execute function supervision_private.audit_change();
create trigger audit_supervision_assignments after insert or update or delete on public.supervision_assignments for each row execute function supervision_private.audit_change();
create trigger audit_lesson_plans after insert or update or delete on public.lesson_plans for each row execute function supervision_private.audit_change();
create trigger audit_teaching_videos after insert or update or delete on public.teaching_videos for each row execute function supervision_private.audit_change();
create trigger audit_video_comments after insert or update or delete on public.video_comments for each row execute function supervision_private.audit_change();
create trigger audit_assessment_criteria after insert or update or delete on public.assessment_criteria for each row execute function supervision_private.audit_change();
create trigger audit_assessments after insert or update or delete on public.assessments for each row execute function supervision_private.audit_change();
create trigger audit_assessment_scores after insert or update or delete on public.assessment_scores for each row execute function supervision_private.audit_change();
create trigger audit_reflections after insert or update or delete on public.reflections for each row execute function supervision_private.audit_change();
create trigger audit_development_plans after insert or update or delete on public.development_plans for each row execute function supervision_private.audit_change();
create trigger audit_messages after insert or update or delete on public.messages for each row execute function supervision_private.audit_change();
create trigger audit_notifications after insert or update or delete on public.notifications for each row execute function supervision_private.audit_change();
create index user_roles_school_id_idx on public.user_roles(school_id);
create index supervision_cycles_school_id_idx on public.supervision_cycles(school_id);
create index supervision_assignments_cycle_id_idx on public.supervision_assignments(cycle_id);
create index supervision_assignments_teacher_id_idx on public.supervision_assignments(teacher_id);
create index supervision_assignments_supervisor_id_idx on public.supervision_assignments(supervisor_id);
create index lesson_plans_assignment_id_idx on public.lesson_plans(assignment_id);
create index teaching_videos_assignment_id_idx on public.teaching_videos(assignment_id);
create index video_comments_video_id_idx on public.video_comments(video_id);
create index video_comments_author_id_idx on public.video_comments(author_id);
create index assessments_assignment_id_idx on public.assessments(assignment_id);
create index assessments_assessor_id_idx on public.assessments(assessor_id);
create index assessment_scores_criterion_id_idx on public.assessment_scores(criterion_id);
create index reflections_assignment_id_idx on public.reflections(assignment_id);
create index development_plans_assignment_id_idx on public.development_plans(assignment_id);
create index messages_assignment_id_idx on public.messages(assignment_id);
create index messages_sender_id_idx on public.messages(sender_id);
create index notifications_recipient_id_idx on public.notifications(recipient_id);
create index notifications_assignment_id_idx on public.notifications(assignment_id);
create index audit_logs_created_at_idx on public.audit_logs(created_at);
create index audit_logs_actor_id_idx on public.audit_logs(actor_id);

-- Private Storage: metadata must exist first; no overwrites/deletes from clients.
-- Limits are proposed; global Storage limit may be lower.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values
 ('lesson-plans','lesson-plans',false,10485760,array['application/pdf']),
 ('teaching-videos','teaching-videos',false,52428800,array['video/mp4']);
create policy edumentor_lesson_plans_read on storage.objects for select to authenticated using(bucket_id='lesson-plans' and exists(select 1 from public.lesson_plans d where d.object_path=name));
create policy edumentor_lesson_plans_upload on storage.objects for insert to authenticated with check(bucket_id='lesson-plans' and exists(select 1 from public.lesson_plans d where d.object_path=name and d.status='draft' and supervision_private.assignment_role(d.assignment_id,'teacher',true)));
create policy edumentor_teaching_videos_read on storage.objects for select to authenticated using(bucket_id='teaching-videos' and exists(select 1 from public.teaching_videos d where d.object_path=name));
create policy edumentor_teaching_videos_upload on storage.objects for insert to authenticated with check(bucket_id='teaching-videos' and exists(select 1 from public.teaching_videos d where d.object_path=name and d.status='draft' and supervision_private.assignment_role(d.assignment_id,'teacher',true)));
-- Existing public.rls_auto_enable() advisor finding is intentionally not changed here.
-- Realtime publication, Auth invitations, server-side transitions and Storage cleanup are future reviewed migrations/functions.
