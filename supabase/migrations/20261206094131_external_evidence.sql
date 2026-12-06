-- External evidence URLs. Additive only: retain legacy private files and old paths.
-- Canonical URL constraints reject arbitrary destinations and query credentials.
alter table public.lesson_plans add column external_url text
 check (external_url is null or (length(external_url)<=256 and
 external_url ~ '^https://drive[.]google[.]com/file/d/[A-Za-z0-9_-]{10,150}/view$'));
alter table public.teaching_videos add column external_url text
 check (external_url is null or external_url ~ '^https://www[.]youtube[.]com/watch[?]v=[A-Za-z0-9_-]{11}$');
grant insert(external_url), update(external_url) on public.lesson_plans to authenticated;
grant insert(external_url), update(external_url) on public.teaching_videos to authenticated;
-- Existing draft policies protect assignment, school and immutable submitted rows.

-- Explicit teacher attestation, not provider permission or MIME verification.
-- Keep legacy storage rows valid. Only new linked submissions may use this transition.
alter table public.lesson_plans add column external_share_confirmed boolean not null default false,
 add constraint lesson_plan_link_attestation check (not external_share_confirmed or (status='submitted' and external_url is not null));
alter table public.teaching_videos add column external_share_confirmed boolean not null default false,
 add constraint teaching_video_link_attestation check (not external_share_confirmed or (status='submitted' and external_url is not null));
grant update(status,external_share_confirmed) on public.lesson_plans to authenticated;
grant update(status,external_share_confirmed) on public.teaching_videos to authenticated;
create policy lesson_plan_link_submit on public.lesson_plans for update to authenticated
 using (status='draft' and supervision_private.assignment_role(assignment_id,'teacher',true))
 with check (status='submitted' and external_url is not null and external_share_confirmed and supervision_private.assignment_role(assignment_id,'teacher',true));
create policy teaching_video_link_submit on public.teaching_videos for update to authenticated
 using (status='draft' and supervision_private.assignment_role(assignment_id,'teacher',true))
 with check (status='submitted' and external_url is not null and external_share_confirmed and supervision_private.assignment_role(assignment_id,'teacher',true));
-- Existing policies permit only draft INSERT and draft UPDATE; no client can reopen a submitted row.
-- Explicit attestation is stored with the immutable submitted link and existing audit history.
