-- External evidence URLs. Additive only: retain legacy private files and old paths.
-- Canonical URL constraints reject arbitrary destinations and query credentials.
alter table public.lesson_plans add column external_url text
 check (external_url is null or (length(external_url)<=256 and
 external_url ~ '^https://(drive[.]google[.]com/file/d/[A-Za-z0-9_-]{10,150}/view|docs[.]google[.]com/document/d/[A-Za-z0-9_-]{10,150}/edit)$'));
alter table public.teaching_videos add column external_url text
 check (external_url is null or external_url ~ '^https://www[.]youtube[.]com/watch[?]v=[A-Za-z0-9_-]{11}$');
grant insert(external_url), update(external_url) on public.lesson_plans to authenticated;
grant insert(external_url), update(external_url) on public.teaching_videos to authenticated;
-- Existing draft policies protect assignment, school and immutable submitted rows.
-- Submission is deliberately NOT granted yet: an external URL is not proof of
-- permissions, content, consent or duration. The trusted release gate is separate.
