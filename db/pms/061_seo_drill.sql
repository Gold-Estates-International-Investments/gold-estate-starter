-- 061: PMS → SEO & Content.
-- 1. seo_drill(): for one search term the pages Google shows for it, or for one page the search
--    terms it is shown for (which article answers "welke costa is torrevieja"?).
-- 2. Region and town pages (/nl-be/regios/…, /regions/…) count as their own kind "regio".
-- Safe to run more than once.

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
    when parts[1] ~ '^(regios|regions|regiones|regionen|regiony)$' then 'regio'
    when array_length(parts, 1) >= 2 then 'woning'
    else 'overig'
  end from p
$$;

create or replace function public.seo_drill(
  _from date, _to date, _query text default null, _page text default null, _limit int default 30)
returns table (key text, clicks bigint, impressions bigint, ctr real, avg_position real)
language sql stable security definer set search_path = public as $$
  with r as (
    select case when _query is not null then private.seo_path(g.page) else g.query end as key,
           g.clicks, g.impressions, g.position
    from public.gsc_rows g
    where private.is_staff(auth.uid())
      and g.date between _from and _to
      and (_query is null or g.query = _query)
      and (_page is null or private.seo_path(g.page) = _page)
      and (_query is not null or _page is not null)
  ), agg as (
    select key, sum(clicks) as clicks, sum(impressions) as impressions,
           (sum(position * impressions) / nullif(sum(impressions), 0))::real as pos
    from r group by key
  )
  select key, clicks, impressions,
         case when impressions > 0 then clicks::real / impressions else 0 end, pos
  from agg
  order by impressions desc
  limit least(greatest(_limit, 1), 200)
$$;
revoke all on function public.seo_drill(date, date, text, text, int) from public, anon;
grant execute on function public.seo_drill(date, date, text, text, int) to authenticated;
