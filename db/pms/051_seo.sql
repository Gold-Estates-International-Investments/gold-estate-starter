-- 051: SEO & Content (PMS → SEO & Content). Search Console figures per day, fetched by the site
-- through the Search Console API (src/lib/gsc.server.ts; GitHub Action "SEO"): 16 months once,
-- then every night the last 5 days again (Google is 2–3 days behind).
--
-- gsc_rows   one row per day × query × page × country × device (Google leaves out rare,
--            anonymised queries; the day totals are in gsc_days).
-- gsc_days   day totals and how many rows Google gave; 50,000 = Google's limit per day
--            (then the dashboard warns: look at the BigQuery export).
-- seo_ideas  the weekly "Wat maken we?" list made by Claude.
-- Functions seo_* return the dashboard figures (staff only).

create table if not exists public.gsc_rows (
  date date not null,
  query text not null,
  page text not null,
  country text not null,
  device text not null,
  clicks int not null default 0,
  impressions int not null default 0,
  ctr real not null default 0,
  position real not null default 0
);
create index if not exists gsc_rows_date_idx on public.gsc_rows (date);
create index if not exists gsc_rows_page_idx on public.gsc_rows (page, date);

create table if not exists public.gsc_days (
  date date primary key,
  clicks int not null default 0,
  impressions int not null default 0,
  position real,
  rows int not null default 0,
  truncated boolean not null default false,
  fetched_at timestamptz not null default now()
);

create table if not exists public.seo_ideas (
  id bigint generated always as identity primary key,
  week date not null,
  items jsonb not null,
  created_at timestamptz not null default now()
);

alter table public.gsc_rows enable row level security;
alter table public.gsc_days enable row level security;
alter table public.seo_ideas enable row level security;
revoke all on public.gsc_rows, public.gsc_days, public.seo_ideas from anon;
grant select on public.gsc_days, public.seo_ideas to authenticated;
drop policy if exists "Staff read gsc days" on public.gsc_days;
create policy "Staff read gsc days" on public.gsc_days
  for select to authenticated using ((select private.is_staff((select auth.uid()))));
drop policy if exists "Staff read seo ideas" on public.seo_ideas;
create policy "Staff read seo ideas" on public.seo_ideas
  for select to authenticated using ((select private.is_staff((select auth.uid()))));

-- Language and kind of page from the URL (same rules as src/lib/lead-tags.ts).
create or replace function private.seo_path(_page text)
returns text language sql immutable as $$
  select coalesce(nullif(regexp_replace(_page, '^https?://[^/]+', ''), ''), '/')
$$;
create or replace function private.seo_lang(_page text)
returns text language sql immutable as $$
  select coalesce(substring(private.seo_path(_page) from '^/(nl-be|nl|fr-be|fr|es|de|pl|en)(/|$)'), 'en')
$$;
create or replace function private.seo_kind(_page text)
returns text language sql immutable as $$
  with p as (
    select array_remove(string_to_array(
      regexp_replace(private.seo_path(_page), '^/(nl-be|nl|fr-be|fr|es|de|pl|en)(/|$)', '/'), '/'), '') as parts
  )
  select case
    when coalesce(array_length(parts, 1), 0) = 0 then 'home'
    when parts[1] = 'blog' then 'blog'
    when parts[1] ~ '^(guides|gidsen|guias|ratgeber|poradniki)$' then 'gids'
    when parts[1] ~ '^(projects|projecten|projets|proyectos|projekte|projekty)$' then 'project'
    when array_length(parts, 1) >= 2 then 'woning'
    else 'overig'
  end from p
$$;

-- A question a buyer types (start word or question mark, in the site languages).
create or replace function private.seo_is_question(_q text)
returns boolean language sql immutable as $$
  select _q ~ '\?'
      or _q ~* '^(wat|hoe|waar|wanneer|welke|welk|waarom|wie|kan|kun|mag|moet|is|zijn|heb|hoeveel|'
               'what|how|where|when|which|why|who|can|is|are|do|does|should|'
               'que|quoi|comment|ou|quand|quel|quelle|pourquoi|combien|est-ce|peut|'
               'qué|que|cómo|como|dónde|donde|cuándo|cual|cuál|por qué|cuanto|cuánto|puedo|'
               'was|wie|wo|wann|welche|warum|kann|ist|'
               'co|jak|gdzie|kiedy|który|dlaczego|ile|czy)\s'
$$;

-- Totals per day (charts, before/after the move).
create or replace function public.seo_daily(_from date, _to date)
returns table (date date, clicks int, impressions int, ctr real, avg_position real, rows int, truncated boolean)
language sql stable security definer set search_path = public as $$
  select d.date, d.clicks, d.impressions,
         case when d.impressions > 0 then d.clicks::real / d.impressions else 0 end,
         d.position, d.rows, d.truncated
  from public.gsc_days d
  where private.is_staff(auth.uid()) and d.date between _from and _to
  order by d.date
$$;

-- Grouped figures: _by = query | page | country | device | lang | kind.
-- _min_pos/_max_pos: e.g. 8–15 for opportunities; _questions: only buyers' questions;
-- _kind: only one kind of page (woning, gids, blog, project, home, overig).
create or replace function public.seo_group(
  _from date, _to date, _by text,
  _min_pos real default null, _max_pos real default null,
  _questions boolean default false, _kind text default null, _limit int default 50)
returns table (key text, clicks bigint, impressions bigint, ctr real, avg_position real)
language sql stable security definer set search_path = public as $$
  with r as (
    select case _by
             when 'query' then g.query
             when 'page' then private.seo_path(g.page)
             when 'country' then upper(g.country)
             when 'device' then g.device
             when 'lang' then private.seo_lang(g.page)
             when 'kind' then private.seo_kind(g.page)
           end as key,
           g.clicks, g.impressions, g.position
    from public.gsc_rows g
    where private.is_staff(auth.uid())
      and g.date between _from and _to
      and (not _questions or private.seo_is_question(g.query))
      and (_kind is null or private.seo_kind(g.page) = _kind)
  ), agg as (
    select key, sum(clicks) as clicks, sum(impressions) as impressions,
           (sum(position * impressions) / nullif(sum(impressions), 0))::real as pos
    from r group by key
  )
  select key, clicks, impressions,
         case when impressions > 0 then clicks::real / impressions else 0 end, pos
  from agg
  where (_min_pos is null or pos >= _min_pos) and (_max_pos is null or pos <= _max_pos)
  order by case when _min_pos is not null then impressions else clicks end desc, impressions desc
  limit least(greatest(_limit, 1), 500)
$$;

-- Pages that bring leads from Google (lead tag source-google), with their Google clicks and
-- best queries in the same period.
create or replace function public.seo_lead_pages(_from date, _to date, _limit int default 30)
returns table (page text, leads bigint, clicks bigint, impressions bigint, top_queries text[])
language sql stable security definer set search_path = public as $$
  with l as (
    select private.seo_path(coalesce(page, '/')) as page, count(*) as leads
    from public.leads
    where private.is_staff(auth.uid())
      and created_at >= _from and created_at < _to + 1
      and 'source-google' = any(tags)
    group by 1
  )
  select l.page, l.leads,
         coalesce(sum(g.clicks), 0), coalesce(sum(g.impressions), 0),
         (select array_agg(q.query order by q.c desc) from (
            select g2.query, sum(g2.clicks) as c from public.gsc_rows g2
            where private.seo_path(g2.page) = l.page and g2.date between _from and _to
            group by g2.query order by c desc limit 5) q)
  from l
  left join public.gsc_rows g on private.seo_path(g.page) = l.page and g.date between _from and _to
  group by l.page, l.leads
  order by l.leads desc
  limit least(greatest(_limit, 1), 200)
$$;

revoke all on function public.seo_daily(date, date) from public, anon;
revoke all on function public.seo_group(date, date, text, real, real, boolean, text, int) from public, anon;
revoke all on function public.seo_lead_pages(date, date, int) from public, anon;
grant execute on function public.seo_daily(date, date) to authenticated;
grant execute on function public.seo_group(date, date, text, real, real, boolean, text, int) to authenticated;
grant execute on function public.seo_lead_pages(date, date, int) to authenticated;

-- The same figures for the server itself (service role, used for the weekly Claude summary).
create or replace function public.seo_group_admin(
  _from date, _to date, _by text,
  _min_pos real default null, _max_pos real default null,
  _questions boolean default false, _kind text default null, _limit int default 50)
returns table (key text, clicks bigint, impressions bigint, ctr real, avg_position real)
language sql stable security definer set search_path = public as $$
  with r as (
    select case _by
             when 'query' then g.query
             when 'page' then private.seo_path(g.page)
             when 'country' then upper(g.country)
             when 'device' then g.device
             when 'lang' then private.seo_lang(g.page)
             when 'kind' then private.seo_kind(g.page)
           end as key,
           g.clicks, g.impressions, g.position
    from public.gsc_rows g
    where g.date between _from and _to
      and (not _questions or private.seo_is_question(g.query))
      and (_kind is null or private.seo_kind(g.page) = _kind)
  ), agg as (
    select key, sum(clicks) as clicks, sum(impressions) as impressions,
           (sum(position * impressions) / nullif(sum(impressions), 0))::real as pos
    from r group by key
  )
  select key, clicks, impressions,
         case when impressions > 0 then clicks::real / impressions else 0 end, pos
  from agg
  where (_min_pos is null or pos >= _min_pos) and (_max_pos is null or pos <= _max_pos)
  order by case when _min_pos is not null then impressions else clicks end desc, impressions desc
  limit least(greatest(_limit, 1), 500)
$$;
revoke all on function public.seo_group_admin(date, date, text, real, real, boolean, text, int)
  from public, anon, authenticated;
grant execute on function public.seo_group_admin(date, date, text, real, real, boolean, text, int)
  to service_role;
