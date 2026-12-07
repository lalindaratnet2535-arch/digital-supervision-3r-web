-- Reuse the existing private lesson-plans bucket and teacher-only upload policy.
create function supervision_private.submit_lesson_plan_pdf_checked(p_plan_id uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare plan public.lesson_plans%rowtype;
begin
 if auth.uid() is null then raise exception 'not permitted' using errcode='42501'; end if;
 select * into plan from public.lesson_plans p where p.id=p_plan_id and p.status='draft'
  and p.external_url is null and supervision_private.assignment_role(p.assignment_id,'teacher',true)
  for update;
 if not found then raise exception 'not permitted' using errcode='42501'; end if;
 if not exists(select 1 from storage.objects o where o.bucket_id='lesson-plans' and o.name=plan.object_path
  and o.metadata->>'mimetype'='application/pdf') then
  raise exception 'private PDF upload required' using errcode='23514';
 end if;
 update public.lesson_plans set status='submitted' where id=plan.id;
 return plan.id;
end $$;
revoke all on function supervision_private.submit_lesson_plan_pdf_checked(uuid) from public,anon,authenticated;
grant execute on function supervision_private.submit_lesson_plan_pdf_checked(uuid) to authenticated;
create function public.submit_lesson_plan_pdf(p_plan_id uuid) returns uuid
language sql security invoker set search_path='' as $$
 select supervision_private.submit_lesson_plan_pdf_checked(p_plan_id)
$$;
revoke all on function public.submit_lesson_plan_pdf(uuid) from public,anon,authenticated;
grant execute on function public.submit_lesson_plan_pdf(uuid) to authenticated;
