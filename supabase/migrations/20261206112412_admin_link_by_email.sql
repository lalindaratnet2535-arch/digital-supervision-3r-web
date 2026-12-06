-- Resolve only the exact confirmed Auth email for an active central Admin.
-- No Auth table grants, account creation, password access, or list/search endpoint.
create function supervision_private.resolve_linkable_auth_id(p_email text)
returns uuid language plpgsql stable security definer set search_path='' as $$
declare target uuid;
begin
 if auth.uid() is null or not supervision_private.is_admin() then
  raise exception 'account linking denied' using errcode='42501';
 end if;
 if p_email is null or length(btrim(p_email)) not between 3 and 254 then
  raise exception 'account unavailable' using errcode='22023';
 end if;
 select u.id into strict target from auth.users u
 where lower(u.email)=lower(btrim(p_email)) and u.email_confirmed_at is not null
 and not u.is_anonymous and not u.is_sso_user
 and (u.banned_until is null or u.banned_until<=now())
 and not exists(select 1 from public.user_roles r where r.user_id=u.id);
 return target;
 exception when no_data_found or too_many_rows then
  raise exception 'account unavailable' using errcode='22023';
end $$;
revoke all on function supervision_private.resolve_linkable_auth_id(text) from public,anon,authenticated;
grant execute on function supervision_private.resolve_linkable_auth_id(text) to authenticated;
create function public.link_school_account_by_email(p_email text,p_display_name text,p_school_id uuid,p_role text)
returns uuid language plpgsql security invoker set search_path='' as $$
begin
 if not supervision_private.is_admin() or p_role is null or p_role not in ('director','supervisor','teacher') then
  raise exception 'account linking denied' using errcode='42501';
 end if;
 return public.link_school_account(supervision_private.resolve_linkable_auth_id(p_email),p_display_name,p_school_id,p_role);
end $$;
revoke all on function public.link_school_account_by_email(text,text,uuid,text) from public,anon,authenticated;
grant execute on function public.link_school_account_by_email(text,text,uuid,text) to authenticated;
