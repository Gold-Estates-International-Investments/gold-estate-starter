-- 055: Since when a home is off the market (sold or no longer in the feed). Its page stays
-- online with "sold" and similar homes; after 6 months the page gets "noindex"
-- (src/components/listings/property-page.tsx), so Google drops it but old links still work.
create or replace function public.property_off_market_since(_reference text)
returns timestamptz
language sql
stable
security definer
set search_path = public
as $$
  select case
    when p.sold then coalesce(p.sold_at, p.archived_at, p.updated_at)
    when p.archived_at is not null then p.archived_at
  end
  from public.properties p
  where p.reference = _reference
  limit 1
$$;
revoke all on function public.property_off_market_since(text) from public;
grant execute on function public.property_off_market_since(text) to anon, authenticated;

-- The homes sitemap leaves out homes sold more than 6 months ago (same as 049 otherwise).
create or replace function public.sitemap_properties_after(_after_id bigint default 0, _limit int default 1000)
returns table (id bigint, reference text, updated_at timestamptz, titles jsonb)
language sql
stable
security definer
set search_path = public
as $$
  select page.id, page.reference, page.updated_at,
         coalesce(tr.titles, src.titles, '{}'::jsonb)
  from (
    select p.id, p.reference, p.updated_at
    from public.properties p
    where p.published and p.archived_at is null and p.id > coalesce(_after_id, 0)
      -- Sold more than 6 months ago: the page has "noindex", so not in the sitemap either.
      and not (p.sold and coalesce(p.sold_at, p.updated_at) < now() - interval '6 months')
    order by p.id
    limit least(greatest(coalesce(_limit, 1000), 1), 2000)
  ) page
  left join lateral (
    select jsonb_object_agg(t.locale, t.title) as titles
    from public.property_translations t
    where t.property_id = page.id and coalesce(t.title, '') <> ''
  ) tr on true
  left join lateral (
    select jsonb_build_object('en', st.title) as titles
    from public.property_source_texts st
    where st.property_id = page.id and coalesce(st.title, '') <> ''
    order by (st.locale = 'en') desc
    limit 1
  ) src on true
  order by page.id
$$;

revoke all on function public.sitemap_properties_after(bigint, int) from public;
grant execute on function public.sitemap_properties_after(bigint, int) to anon, authenticated;
