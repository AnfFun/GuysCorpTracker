-- Only the owner (Vlad) changes shares. Other partners still see them.

create or replace function public.set_shares(parts jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'Europe/Kyiv')::date;
  pid uuid;
  total numeric;
begin
  if not exists (select 1 from public.profiles where id = (select auth.uid()) and is_owner) then
    raise exception 'Only the owner can change shares' using errcode = '42501';
  end if;
  if jsonb_typeof(parts) <> 'array'
     or jsonb_array_length(parts) <> (select count(*) from public.profiles)
     or exists (select 1 from public.profiles p
                where not exists (select 1 from jsonb_array_elements(parts) e where (e->>'profile_id')::uuid = p.id)) then
    raise exception 'Give a share for each of the partners';
  end if;
  if exists (select 1 from jsonb_array_elements(parts) e where (e->>'pct')::numeric < 0) then
    raise exception 'Shares cannot be negative';
  end if;
  select sum((e->>'pct')::numeric) into total from jsonb_array_elements(parts) e;
  if total <> 100 then
    raise exception 'Shares must add up to 100%%, not %', total;
  end if;

  delete from public.share_periods where starts_on = today;
  insert into public.share_periods (starts_on, created_by) values (today, auth.uid()) returning id into pid;
  insert into public.share_period_parts (period_id, profile_id, pct)
    select pid, (e->>'profile_id')::uuid, (e->>'pct')::numeric from jsonb_array_elements(parts) e;
  return pid;
end $$;

revoke execute on function public.set_shares(jsonb) from anon, public;
grant execute on function public.set_shares(jsonb) to authenticated;
