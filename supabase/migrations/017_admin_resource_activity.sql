begin;

create function public.admin_activity_for_resource(p_resource_id uuid)
returns setof public.activity_events
language plpgsql stable security invoker set search_path = ''
as $$
begin
  if not coalesce(public.is_admin(), false) then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;

  return query select event.*
  from public.activity_events event
  where event.resource_id = p_resource_id;
end;
$$;

revoke all on function public.admin_activity_for_resource(uuid) from public, anon, authenticated;
grant execute on function public.admin_activity_for_resource(uuid) to authenticated;

commit;
