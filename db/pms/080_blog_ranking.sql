-- 080: which blog articles Google shows most (Search Console, db/pms/051), for refreshing the
-- 50 best first, and what a refresh brought.
-- blog_gsc_ranking(_days): per article the clicks, impressions and position of the last _days,
--   its current address and its old addresses (legacy_urls) counted together.
-- blog_refresh_effect(_days): per refreshed article the same figures for _days before and after
--   the refresh, and the requests and property alerts sent from the article.
-- Staff and the server only. Safe to run more than once.

create or replace function public.blog_gsc_ranking(_days int default 90)
returns table (post_id bigint, clicks bigint, impressions bigint, avg_position real)
language sql stable security definer set search_path = public as $$
  with g as (
    select private.seo_path(r.page) as p, sum(r.clicks) as c, sum(r.impressions) as i,
           sum(r.position * r.impressions) as pw
    from public.gsc_rows r
    where r.date >= current_date - least(greatest(_days, 7), 730)
      and (auth.role() = 'service_role' or private.is_staff(auth.uid()))
      and (r.page ~ '/blog/' or r.page ~ '/[0-9]{2,6}-')
    group by 1
  ), m as (
    select b.id as post_id, g.c, g.i, g.pw
    from g
    join public.blog_posts b
      on b.kind = 'article'
     and (substring(g.p from '/blog/([0-9]+)-')::bigint in (b.id, b.legacy_id)
          or exists (select 1 from unnest(b.legacy_urls) u where private.seo_path(u) = g.p))
  )
  select post_id, sum(c)::bigint, sum(i)::bigint, (sum(pw) / nullif(sum(i), 0))::real
  from m group by post_id
  order by sum(c) desc, sum(i) desc
$$;
revoke all on function public.blog_gsc_ranking(int) from public, anon;
grant execute on function public.blog_gsc_ranking(int) to authenticated, service_role;

-- The searches an article is found with (top 15 by impressions), to keep them when refreshing.
create or replace function public.blog_gsc_queries(_post_id bigint, _days int default 180)
returns table (query text, clicks bigint, impressions bigint)
language sql stable security definer set search_path = public as $$
  select r.query, sum(r.clicks)::bigint, sum(r.impressions)::bigint
  from public.gsc_rows r
  join public.blog_posts b on b.id = _post_id
  where r.date >= current_date - least(greatest(_days, 7), 730)
    and (auth.role() = 'service_role' or private.is_staff(auth.uid()))
    and (substring(private.seo_path(r.page) from '/blog/([0-9]+)-')::bigint in (b.id, b.legacy_id)
         or exists (select 1 from unnest(b.legacy_urls) u where private.seo_path(u) = private.seo_path(r.page)))
  group by r.query
  order by sum(r.impressions) desc
  limit 15
$$;
revoke all on function public.blog_gsc_queries(bigint, int) from public, anon;
grant execute on function public.blog_gsc_queries(bigint, int) to authenticated, service_role;

create or replace function public.blog_refresh_effect(_days int default 28)
returns table (
  post_id bigint, refreshed_at timestamptz,
  clicks_before bigint, clicks_after bigint, impressions_before bigint, impressions_after bigint,
  position_before real, position_after real, leads_after bigint, alerts_after bigint
)
language sql stable security definer set search_path = public as $$
  with b as (
    select id, legacy_id, legacy_urls, refreshed_at from public.blog_posts
    where refreshed_at is not null and kind = 'article'
      and (auth.role() = 'service_role' or private.is_staff(auth.uid()))
  ), g as (
    select b.id as post_id,
      sum(r.clicks) filter (where r.date < b.refreshed_at::date) as cb,
      sum(r.clicks) filter (where r.date >= b.refreshed_at::date) as ca,
      sum(r.impressions) filter (where r.date < b.refreshed_at::date) as ib,
      sum(r.impressions) filter (where r.date >= b.refreshed_at::date) as ia,
      sum(r.position * r.impressions) filter (where r.date < b.refreshed_at::date) as pb,
      sum(r.position * r.impressions) filter (where r.date >= b.refreshed_at::date) as pa
    from b join public.gsc_rows r
      on r.date between b.refreshed_at::date - _days and b.refreshed_at::date + _days
     and (substring(private.seo_path(r.page) from '/blog/([0-9]+)-')::bigint in (b.id, b.legacy_id)
          or exists (select 1 from unnest(b.legacy_urls) u where private.seo_path(u) = private.seo_path(r.page)))
    group by b.id
  ), l as (
    select b.id as post_id,
      count(*) filter (where x.form <> 'woningalert') as leads,
      count(*) filter (where x.form = 'woningalert') as alerts
    from b join public.leads x
      on x.created_at >= b.refreshed_at
     and substring(coalesce(x.page, '') from '/blog/([0-9]+)-')::bigint in (b.id, b.legacy_id)
    group by b.id
  )
  select b.id, b.refreshed_at,
    coalesce(g.cb, 0)::bigint, coalesce(g.ca, 0)::bigint, coalesce(g.ib, 0)::bigint, coalesce(g.ia, 0)::bigint,
    (g.pb / nullif(g.ib, 0))::real, (g.pa / nullif(g.ia, 0))::real,
    coalesce(l.leads, 0)::bigint, coalesce(l.alerts, 0)::bigint
  from b left join g on g.post_id = b.id left join l on l.post_id = b.id
  order by b.refreshed_at desc
$$;
revoke all on function public.blog_refresh_effect(int) from public, anon;
grant execute on function public.blog_refresh_effect(int) to authenticated, service_role;

notify pgrst, 'reload schema';
