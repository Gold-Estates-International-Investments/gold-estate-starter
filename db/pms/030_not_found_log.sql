-- 030: Addresses that gave "not found" (404) on the website, for PMS → Aanvragen.
--
-- After the domain moves, old links that still end on an error page show up here (with how
-- often and from where), so a redirect can be added. Only the path and the referring site
-- are kept, no personal data. Capped at 20,000 addresses; kept 90 days.
-- Safe to run more than once.

create table if not exists public.not_found_log (
  path text primary key,
  hits int not null default 1,
  referrer text,
  first_seen timestamptz not null default now(),
  last_seen timestamptz not null default now()
);

create index if not exists not_found_log_recent_idx on public.not_found_log (last_seen desc);

alter table public.not_found_log enable row level security;
revoke all on public.not_found_log from anon;
revoke insert, update, delete on public.not_found_log from authenticated;
grant select on public.not_found_log to authenticated;

drop policy if exists "Staff read not found log" on public.not_found_log;
create policy "Staff read not found log" on public.not_found_log
  for select to authenticated using ((select private.is_staff((select auth.uid()))));

-- Called by the website server for every 404 (anon key).
create or replace function public.log_not_found(_path text, _referrer text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if _path is null or length(_path) > 300 or _path !~ '^/' then
    return;
  end if;
  delete from public.not_found_log where last_seen < now() - interval '90 days';
  if (select count(*) from public.not_found_log) >= 20000
     and not exists (select 1 from public.not_found_log where path = _path) then
    return;
  end if;
  insert into public.not_found_log as l (path, referrer)
  values (_path, left(_referrer, 300))
  on conflict (path) do update
    set hits = l.hits + 1,
        last_seen = now(),
        referrer = coalesce(left(excluded.referrer, 300), l.referrer);
end
$$;

revoke all on function public.log_not_found(text, text) from public;
grant execute on function public.log_not_found(text, text) to anon, authenticated;
