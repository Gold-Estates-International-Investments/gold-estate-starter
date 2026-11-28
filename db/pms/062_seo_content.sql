-- 062: PMS → SEO & Content → "Nieuwe pagina's": what the region and town pages bring, per page:
-- Google impressions, clicks and position, the first day Google showed the page, and the
-- requests (leads) sent from that page (all sources, and from Google). Safe to run more than once.

create or replace function public.seo_content(_from date, _to date, _kind text default 'regio')
returns table (
  page text, clicks bigint, impressions bigint, ctr real, avg_position real,
  first_seen date, leads bigint, google_leads bigint
)
language sql stable security definer set search_path = public as $$
  with g as (
    select private.seo_path(r.page) as p,
           sum(r.clicks) as clicks, sum(r.impressions) as impressions,
           (sum(r.position * r.impressions) / nullif(sum(r.impressions), 0))::real as pos,
           min(r.date) as first_seen
    from public.gsc_rows r
    where private.is_staff(auth.uid())
      and r.date between _from and _to
      and private.seo_kind(r.page) = _kind
    group by 1
  ), l as (
    select split_part(private.seo_path(coalesce(x.page, '/')), '?', 1) as p,
           count(*) as leads,
           count(*) filter (where 'source-google' = any(x.tags)) as google_leads
    from public.leads x
    where private.is_staff(auth.uid())
      and x.created_at >= _from and x.created_at < _to + 1
      and private.seo_kind(coalesce(x.page, '/')) = _kind
    group by 1
  )
  select coalesce(g.p, l.p), coalesce(g.clicks, 0), coalesce(g.impressions, 0),
         case when coalesce(g.impressions, 0) > 0 then g.clicks::real / g.impressions else 0 end,
         g.pos, g.first_seen, coalesce(l.leads, 0), coalesce(l.google_leads, 0)
  from g full join l on l.p = g.p
  order by coalesce(g.impressions, 0) desc, coalesce(l.leads, 0) desc
$$;
revoke all on function public.seo_content(date, date, text) from public, anon;
grant execute on function public.seo_content(date, date, text) to authenticated;
