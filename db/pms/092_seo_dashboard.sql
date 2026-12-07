-- 092: SEO & Site Health dashboard (docs/stand-van-zaken.md, "SEO-datapakket").
--
-- Every source is a nightly GitHub task (.github/workflows/seo-data.yml, scripts/seo-data/) that
-- fetches its figures and saves them here through /api/pms/import. The PMS only reads these
-- tables; the live site never calls an outside API for the dashboard.
--
--   seo_runs     one row per run of a source: when, ok, how many items, SE Ranking credits used,
--                a short summary and the link to the GitHub run
--   seo_facts    the figures: (source, date, key, sub) → data (json numbers). Sources: bing_day,
--                bing_query, bing_page, ga4_landing, ga4_lead, psi, crux, serank_pos, sev_brand,
--                sev_prompt, uptime, credits
--   seo_urls     every URL of the sitemaps: IndexNow submission and Google index status
--   seo_actions  the weekly top 10 actions (Monday), aimed at 50 leads a month
--
-- Run once, unchanged. Safe to run again.

create table if not exists public.seo_runs (
  id bigserial primary key,
  source text not null,
  ran_at timestamptz not null default now(),
  ok boolean not null,
  items integer not null default 0,
  credits integer,
  summary text,
  detail jsonb,
  run_url text
);
create index if not exists seo_runs_source_idx on public.seo_runs (source, ran_at desc);

create table if not exists public.seo_facts (
  source text not null,
  date date not null,
  key text not null,
  sub text not null default '',
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (source, date, key, sub)
);
create index if not exists seo_facts_source_date_idx on public.seo_facts (source, date desc);

create table if not exists public.seo_urls (
  url text primary key,
  kind text,
  lastmod date,
  first_seen date not null default current_date,
  last_seen date not null default current_date,
  indexnow_at timestamptz,
  indexnow_lastmod date,
  inspected_at timestamptz,
  verdict text,
  coverage text,
  last_crawl timestamptz,
  google_canonical text,
  indexed boolean,
  not_indexed_since date
);
create index if not exists seo_urls_inspect_idx on public.seo_urls (inspected_at nulls first);

create table if not exists public.seo_actions (
  week date primary key,
  items jsonb not null,
  stats jsonb,
  created_at timestamptz not null default now()
);

alter table public.seo_runs enable row level security;
alter table public.seo_facts enable row level security;
alter table public.seo_urls enable row level security;
alter table public.seo_actions enable row level security;

drop policy if exists "Staff read seo runs" on public.seo_runs;
create policy "Staff read seo runs" on public.seo_runs
  for select to authenticated using ((select private.is_staff((select auth.uid()))));
drop policy if exists "Staff read seo facts" on public.seo_facts;
create policy "Staff read seo facts" on public.seo_facts
  for select to authenticated using ((select private.is_staff((select auth.uid()))));
drop policy if exists "Staff read seo urls" on public.seo_urls;
create policy "Staff read seo urls" on public.seo_urls
  for select to authenticated using ((select private.is_staff((select auth.uid()))));
drop policy if exists "Staff read seo actions" on public.seo_actions;
create policy "Staff read seo actions" on public.seo_actions
  for select to authenticated using ((select private.is_staff((select auth.uid()))));

grant select on public.seo_runs, public.seo_facts, public.seo_urls, public.seo_actions to authenticated;

-- Sums the numbers in seo_facts.data per key (or per part of sub, split on a tab), for a period.
-- Averages are stored as weighted sums (e.g. pos_x_impr), so they can be summed too.
create or replace function private.seo_facts_agg(
  _source text, _from date, _to date, _by text, _order text, _limit int)
returns table (key text, vals jsonb)
language sql stable security definer set search_path = public as $$
  with r as (
    select case _by
             when 'sub' then f.sub
             when 'sub1' then split_part(f.sub, E'\t', 1)
             when 'sub2' then split_part(f.sub, E'\t', 2)
             when 'date' then f.date::text
             else f.key
           end as k,
           e.key as field,
           e.value::text::numeric as v
    from public.seo_facts f, jsonb_each(f.data) e
    where f.source = _source and f.date between _from and _to and jsonb_typeof(e.value) = 'number'
  ), s as (
    select k, field, sum(v) as total from r group by k, field
  ), o as (
    select k, jsonb_object_agg(field, total) as vals from s group by k
  )
  select o.k, o.vals from o
  order by case when _by = 'date' then null else (o.vals ->> coalesce(_order, ''))::numeric end
             desc nulls last,
           o.k
  limit least(greatest(coalesce(_limit, 100), 1), 2000)
$$;

create or replace function public.seo_facts_agg(
  _source text, _from date, _to date, _by text default 'key', _order text default null,
  _limit int default 100)
returns table (key text, vals jsonb)
language sql stable security definer set search_path = public as $$
  select * from private.seo_facts_agg(_source, _from, _to, _by, _order, _limit)
  where private.is_staff(auth.uid())
$$;

-- Website leads (no test leads) per page: all leads, the organic ones (Google, Bing, AI
-- assistants, by the lead's source tag), and Search Console and GA4 figures of that page.
create or replace function private.seo_lead_pages_x(_from date, _to date, _limit int)
returns table (page text, leads bigint, organic bigint, google bigint, clicks bigint,
               impressions bigint, sessions numeric, ga4_leads numeric)
language sql stable security definer set search_path = public as $$
  with l as (
    select private.seo_path(split_part(page, '?', 1)) as page,
           count(*) as leads,
           count(*) filter (where tags && array['source-google', 'source-bing', 'source-ai']) as organic,
           count(*) filter (where 'source-google' = any(tags)) as google
    from public.leads
    where not coalesce(is_test, false) and page is not null
      and created_at >= _from and created_at < _to + 1
    group by 1
  ), g as (
    select private.seo_path(g.page) as page, sum(g.clicks) as clicks, sum(g.impressions) as impressions
    from public.gsc_rows g
    where g.date between _from and _to and private.seo_path(g.page) in (select page from l)
    group by 1
  ), a as (
    select private.seo_path(f.key) as page,
           sum(coalesce((f.data ->> 'sessions')::numeric, 0)) as sessions
    from public.seo_facts f
    where f.source = 'ga4_landing' and f.date between _from and _to
    group by 1
  ), e as (
    select private.seo_path(split_part(f.sub, E'\t', 2)) as page,
           sum(coalesce((f.data ->> 'leads')::numeric, 0)) as ga4_leads
    from public.seo_facts f
    where f.source = 'ga4_lead' and f.date between _from and _to
    group by 1
  )
  select l.page, l.leads, l.organic, l.google, coalesce(g.clicks, 0), coalesce(g.impressions, 0),
         coalesce(a.sessions, 0), coalesce(e.ga4_leads, 0)
  from l
  left join g on g.page = l.page
  left join a on a.page = l.page
  left join e on e.page = l.page
  order by l.leads desc, l.organic desc
  limit least(greatest(coalesce(_limit, 30), 1), 500)
$$;

create or replace function public.seo_lead_pages2(_from date, _to date, _limit int default 30)
returns table (page text, leads bigint, organic bigint, google bigint, clicks bigint,
               impressions bigint, sessions numeric, ga4_leads numeric)
language sql stable security definer set search_path = public as $$
  select * from private.seo_lead_pages_x(_from, _to, _limit) where private.is_staff(auth.uid())
$$;

-- An ESTIMATE of the leads per search term: the organic leads of a page, shared over its search
-- terms by their share of the page's clicks (Google does not say which term a visitor used).
create or replace function private.seo_lead_keywords_x(_from date, _to date, _limit int)
returns table (query text, est_leads numeric, clicks bigint, impressions bigint,
               avg_position real, top_page text)
language sql stable security definer set search_path = public as $$
  with l as (
    select private.seo_path(split_part(page, '?', 1)) as page, count(*) as leads
    from public.leads
    where not coalesce(is_test, false) and page is not null
      and tags && array['source-google', 'source-bing', 'source-ai']
      and created_at >= _from and created_at < _to + 1
    group by 1
  ), g as (
    select private.seo_path(g.page) as page, g.query,
           sum(g.clicks) as c, sum(g.impressions) as i, sum(g.position * g.impressions) as pi
    from public.gsc_rows g
    where g.date between _from and _to and private.seo_path(g.page) in (select page from l)
    group by 1, 2
  ), pt as (
    select page, sum(c) as tot from g group by 1
  ), share as (
    select g.query, g.page, g.c, g.i, g.pi,
           l.leads * g.c::numeric / nullif(pt.tot, 0) as est
    from g join l using (page) join pt using (page)
    where pt.tot > 0
  )
  select query, round(sum(est), 2), sum(c)::bigint, sum(i)::bigint,
         (sum(pi) / nullif(sum(i), 0))::real,
         (array_agg(page order by c desc))[1]
  from share
  group by query
  having sum(est) > 0
  order by 2 desc, 3 desc
  limit least(greatest(coalesce(_limit, 30), 1), 500)
$$;

create or replace function public.seo_lead_keywords(_from date, _to date, _limit int default 30)
returns table (query text, est_leads numeric, clicks bigint, impressions bigint,
               avg_position real, top_page text)
language sql stable security definer set search_path = public as $$
  select * from private.seo_lead_keywords_x(_from, _to, _limit) where private.is_staff(auth.uid())
$$;

-- Lead counts for the 50-a-month target: per month (last 6), and this month by source tag.
create or replace function private.seo_leads_summary_x()
returns jsonb
language sql stable security definer set search_path = public as $$
  with base as (
    select created_at, tags, page
    from public.leads
    where not coalesce(is_test, false)
      and created_at >= date_trunc('month', now() at time zone 'Europe/Brussels') - interval '5 months'
  ), m as (
    select to_char(date_trunc('month', created_at at time zone 'Europe/Brussels'), 'YYYY-MM') as month,
           count(*) as leads,
           count(*) filter (where tags && array['source-google', 'source-bing', 'source-ai']) as organic
    from base group by 1 order by 1
  ), cur as (
    select coalesce(
             (select substring(t from 8) from unnest(tags) t where t like 'source-%' limit 1),
             case when page is null then 'zonder-pagina' else 'onbekend' end) as src
    from base
    where created_at >= date_trunc('month', now() at time zone 'Europe/Brussels') at time zone 'Europe/Brussels'
  )
  select jsonb_build_object(
    'target', 50,
    'months', coalesce((select jsonb_agg(m) from m), '[]'::jsonb),
    'this_month_by_source',
      coalesce((select jsonb_object_agg(src, n) from (select src, count(*) as n from cur group by 1) x), '{}'::jsonb),
    'day_of_month', extract(day from now() at time zone 'Europe/Brussels')::int,
    'days_in_month', extract(day from (date_trunc('month', now() at time zone 'Europe/Brussels') + interval '1 month - 1 day'))::int
  )
$$;

create or replace function public.seo_leads_summary()
returns jsonb
language sql stable security definer set search_path = public as $$
  select case when private.is_staff(auth.uid()) then private.seo_leads_summary_x() end
$$;

-- Search terms with their best page, for the weekly actions (service role only).
create or replace function public.seo_query_pages_admin(
  _from date, _to date, _min_pos real default null, _max_pos real default null,
  _min_impr int default 50, _limit int default 200)
returns table (query text, page text, clicks bigint, impressions bigint, avg_position real)
language sql stable security definer set search_path = public as $$
  with r as (
    select g.query, private.seo_path(g.page) as page, sum(g.clicks) as clicks,
           sum(g.impressions) as impressions,
           (sum(g.position * g.impressions) / nullif(sum(g.impressions), 0))::real as pos
    from public.gsc_rows g
    where g.date between _from and _to
    group by 1, 2
  )
  select query, page, clicks::bigint, impressions::bigint, pos from r
  where impressions >= coalesce(_min_impr, 0)
    and (_min_pos is null or pos >= _min_pos) and (_max_pos is null or pos <= _max_pos)
  order by impressions desc
  limit least(greatest(coalesce(_limit, 200), 1), 2000)
$$;

create or replace function public.seo_lead_pages_admin(_from date, _to date, _limit int default 200)
returns table (page text, leads bigint, organic bigint, google bigint, clicks bigint,
               impressions bigint, sessions numeric, ga4_leads numeric)
language sql stable security definer set search_path = public as $$
  select * from private.seo_lead_pages_x(_from, _to, _limit)
$$;

create or replace function public.seo_leads_summary_admin()
returns jsonb
language sql stable security definer set search_path = public as $$
  select private.seo_leads_summary_x()
$$;

create or replace function public.seo_facts_agg_admin(
  _source text, _from date, _to date, _by text default 'key', _order text default null,
  _limit int default 100)
returns table (key text, vals jsonb)
language sql stable security definer set search_path = public as $$
  select * from private.seo_facts_agg(_source, _from, _to, _by, _order, _limit)
$$;

-- Index status counts per kind of page (for the dashboard).
create or replace function public.seo_index_summary()
returns table (kind text, urls bigint, inspected bigint, indexed bigint, not_indexed bigint,
               waiting_7d bigint)
language sql stable security definer set search_path = public as $$
  select coalesce(kind, 'other'), count(*),
         count(*) filter (where inspected_at is not null),
         count(*) filter (where indexed),
         count(*) filter (where indexed = false),
         count(*) filter (where indexed = false and not_indexed_since <= current_date - 7)
  from public.seo_urls
  where private.is_staff(auth.uid()) and last_seen >= current_date - 3
  group by 1
  order by 2 desc
$$;

revoke all on function private.seo_facts_agg(text, date, date, text, text, int) from public, anon, authenticated;
revoke all on function private.seo_lead_pages_x(date, date, int) from public, anon, authenticated;
revoke all on function private.seo_lead_keywords_x(date, date, int) from public, anon, authenticated;
revoke all on function private.seo_leads_summary_x() from public, anon, authenticated;

revoke all on function public.seo_facts_agg(text, date, date, text, text, int) from public, anon;
revoke all on function public.seo_lead_pages2(date, date, int) from public, anon;
revoke all on function public.seo_lead_keywords(date, date, int) from public, anon;
revoke all on function public.seo_leads_summary() from public, anon;
revoke all on function public.seo_index_summary() from public, anon;
grant execute on function public.seo_facts_agg(text, date, date, text, text, int) to authenticated;
grant execute on function public.seo_lead_pages2(date, date, int) to authenticated;
grant execute on function public.seo_lead_keywords(date, date, int) to authenticated;
grant execute on function public.seo_leads_summary() to authenticated;
grant execute on function public.seo_index_summary() to authenticated;

revoke all on function public.seo_query_pages_admin(date, date, real, real, int, int) from public, anon, authenticated;
revoke all on function public.seo_lead_pages_admin(date, date, int) from public, anon, authenticated;
revoke all on function public.seo_leads_summary_admin() from public, anon, authenticated;
revoke all on function public.seo_facts_agg_admin(text, date, date, text, text, int) from public, anon, authenticated;
grant execute on function public.seo_query_pages_admin(date, date, real, real, int, int) to service_role;
grant execute on function public.seo_lead_pages_admin(date, date, int) to service_role;
grant execute on function public.seo_leads_summary_admin() to service_role;
grant execute on function public.seo_facts_agg_admin(text, date, date, text, text, int) to service_role;

notify pgrst, 'reload schema';
