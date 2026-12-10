-- In-app only; no backfill and no evidence, comment or score content in the alerts.
alter table public.notifications drop constraint notifications_cycle_event_shape,
 add constraint notifications_cycle_event_shape check (
  event_key is null or (assignment_id is not null and event_key in
   ('cycle_activated','lesson_plan_submitted','teaching_video_submitted','reflection_submitted','assessment_published'))
 );

create function supervision_private.notify_supervision_handoff() returns trigger
language plpgsql security definer set search_path='' as $$
declare event_name text; alert_title text; to_teacher boolean;
begin
 if TG_TABLE_SCHEMA <> 'public' then return new; end if;
 if TG_OP = 'UPDATE' then
  if old.status is not distinct from new.status then return new; end if;
 end if;
 to_teacher := TG_TABLE_NAME = 'assessments';
 if to_teacher then
  if new.status <> 'published' then return new; end if;
  event_name := 'assessment_published';
  alert_title := 'ผู้นิเทศเผยแพร่ผลประเมินแล้ว';
 else
  if new.status <> 'submitted' then return new; end if;
  case TG_TABLE_NAME
   when 'lesson_plans' then event_name := 'lesson_plan_submitted'; alert_title := 'ครูส่งแผนการสอนแล้ว';
   when 'teaching_videos' then event_name := 'teaching_video_submitted'; alert_title := 'ครูส่งคลิปการสอนแล้ว';
   when 'reflections' then event_name := 'reflection_submitted'; alert_title := 'ครูส่งบันทึกสะท้อนคิดแล้ว';
   else return new;
  end case;
 end if;
 insert into public.notifications(recipient_id,assignment_id,title,event_key)
 select u.user_id, a.id, alert_title, event_name
 from public.supervision_assignments a
 join public.supervision_cycles c on c.id=a.cycle_id and c.status='active'
 join public.schools s on s.id=c.school_id and s.active
 join public.user_roles u
  on u.school_id=c.school_id and u.active
  and ((to_teacher and u.user_id=a.teacher_id and u.role='teacher')
   or (not to_teacher and u.user_id=a.supervisor_id and u.role in ('director','supervisor')))
 where a.id=new.assignment_id and a.status in ('assigned','in_progress')
 on conflict (recipient_id,assignment_id,event_key) where event_key is not null do nothing;
 return new;
end $$;
revoke all on function supervision_private.notify_supervision_handoff() from public,anon,authenticated;
create trigger notify_supervision_plan_submitted after insert or update of status on public.lesson_plans
 for each row execute function supervision_private.notify_supervision_handoff();
create trigger notify_supervision_video_submitted after insert or update of status on public.teaching_videos
 for each row execute function supervision_private.notify_supervision_handoff();
create trigger notify_supervision_reflection_submitted after insert or update of status on public.reflections
 for each row execute function supervision_private.notify_supervision_handoff();
create trigger notify_supervision_assessment_published after update of status on public.assessments
 for each row execute function supervision_private.notify_supervision_handoff();
