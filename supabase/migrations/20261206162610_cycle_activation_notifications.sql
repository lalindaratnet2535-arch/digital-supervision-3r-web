-- In-app notification only. No email, push, Realtime publication, or backfill.
alter table public.notifications
 add column event_key text,
 add constraint notifications_cycle_event_shape check (
  event_key is null or (event_key='cycle_activated' and assignment_id is not null)
 );
create unique index notifications_unique_assignment_event
 on public.notifications(recipient_id,assignment_id,event_key) where event_key is not null;

create function supervision_private.notify_cycle_activation() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 insert into public.notifications(recipient_id,assignment_id,title,event_key)
 select p.user_id,a.id,'เปิดรอบการนิเทศที่คุณได้รับมอบหมายแล้ว','cycle_activated'
 from public.supervision_assignments a
 join public.schools sc on sc.id=new.school_id and sc.active
 cross join lateral (values (a.teacher_id,true),(a.supervisor_id,false)) p(user_id,is_teacher)
 where a.cycle_id=new.id and a.status='assigned' and exists (
  select 1 from public.user_roles ur
  where ur.user_id=p.user_id and ur.school_id=new.school_id and ur.active
    and ((p.is_teacher and ur.role='teacher')
       or (not p.is_teacher and ur.role in ('supervisor','director')))
 )
 on conflict (recipient_id,assignment_id,event_key) where event_key is not null do nothing;
 return new;
end $$;
revoke all on function supervision_private.notify_cycle_activation() from public,anon,authenticated;
create trigger notify_cycle_activation after update of status on public.supervision_cycles
 for each row when (old.status='planned' and new.status='active')
 execute function supervision_private.notify_cycle_activation();
