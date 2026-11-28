-- 069: our own traffic figures (PMS → SEO & Content → Verkeer). The site counts its requests
-- per 5 minutes: people, Google and other bots, per section of the site, with slow answers
-- (over 3 s), errors (5xx) and the total time. No IP addresses, no addresses of pages, nothing
-- personal: only counters. Kept 90 days. Safe to run more than once.

create table if not exists public.site_traffic (
  bucket timestamptz not null,
  kind text not null check (kind in ('mens', 'google', 'bot')),
  section text not null,
  hits int not null default 0,
  slow int not null default 0,
  errors int not null default 0,
  ms_total bigint not null default 0,
  primary key (bucket, kind, section)
);

alter table public.site_traffic enable row level security;
revoke all on public.site_traffic from anon, authenticated;
grant select on public.site_traffic to authenticated;
grant all on public.site_traffic to service_role;
drop policy if exists "Staff read traffic" on public.site_traffic;
create policy "Staff read traffic" on public.site_traffic
  for select to authenticated using ((select private.is_staff((select auth.uid()))));

-- Adds a batch of counters (called by the site's server with the service role).
create or replace function public.traffic_add(_rows jsonb)
returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into public.site_traffic as t (bucket, kind, section, hits, slow, errors, ms_total)
  select (r->>'bucket')::timestamptz, r->>'kind', left(r->>'section', 40),
         sum((r->>'hits')::int), sum((r->>'slow')::int), sum((r->>'errors')::int),
         sum((r->>'ms')::bigint)
  from jsonb_array_elements(_rows) r
  where r->>'kind' in ('mens', 'google', 'bot')
  group by 1, 2, 3
  on conflict (bucket, kind, section) do update set
    hits = t.hits + excluded.hits, slow = t.slow + excluded.slow,
    errors = t.errors + excluded.errors, ms_total = t.ms_total + excluded.ms_total;
  -- Now and then: forget what is older than 90 days.
  if random() < 0.01 then
    delete from public.site_traffic where bucket < now() - interval '90 days';
  end if;
end $$;

revoke all on function public.traffic_add(jsonb) from public, anon, authenticated;
grant execute on function public.traffic_add(jsonb) to service_role;

-- PMS: per hour and kind (people, Google, other bots) over the last _hours.
create or replace function public.traffic_hours(_hours int default 48)
returns table (hour timestamptz, kind text, hits bigint, slow bigint, errors bigint, avg_ms int)
language sql stable set search_path = public as $$
  select date_trunc('hour', bucket), kind, sum(hits), sum(slow), sum(errors),
         (sum(ms_total) / nullif(sum(hits), 0))::int
  from public.site_traffic
  where bucket >= now() - make_interval(hours => least(greatest(_hours, 1), 2160))
  group by 1, 2 order by 1 desc, 2
$$;

-- PMS: per section of the site and kind over the last _hours.
create or replace function public.traffic_sections(_hours int default 24)
returns table (section text, kind text, hits bigint, slow bigint, errors bigint, avg_ms int)
language sql stable set search_path = public as $$
  select section, kind, sum(hits), sum(slow), sum(errors),
         (sum(ms_total) / nullif(sum(hits), 0))::int
  from public.site_traffic
  where bucket >= now() - make_interval(hours => least(greatest(_hours, 1), 2160))
  group by 1, 2 order by 3 desc limit 300
$$;

revoke all on function public.traffic_hours(int) from public, anon;
revoke all on function public.traffic_sections(int) from public, anon;
grant execute on function public.traffic_hours(int) to authenticated, service_role;
grant execute on function public.traffic_sections(int) to authenticated, service_role;

notify pgrst, 'reload schema';
