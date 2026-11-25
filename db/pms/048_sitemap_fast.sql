-- 048: Fast homes sitemap. sitemap_properties (028) looked up the titles per home with a
-- function call and paged with OFFSET; with the full catalogue a page took more than the
-- 3 seconds Supabase allows for public requests ("statement timeout"), so
-- /sitemaps/homes-*.xml answered 503. This version pages by id (no OFFSET), limits the page
-- first and then joins the titles in one go.

create or replace function public.sitemap_properties_after(_after_id bigint default 0, _limit int default 1000)
returns table (id bigint, reference text, updated_at timestamptz, titles jsonb)
language sql
stable
security definer
set search_path = public
as $$
  with page as (
    select p.id, p.reference, p.updated_at
    from public.properties p
    where p.published and p.archived_at is null and p.id > coalesce(_after_id, 0)
    order by p.id
    limit least(greatest(coalesce(_limit, 1000), 1), 2000)
  ),
  tr as (
    select t.property_id, jsonb_object_agg(t.locale, t.title) as titles
    from public.property_translations t
    join page on page.id = t.property_id
    where coalesce(t.title, '') <> ''
    group by t.property_id
  ),
  src as (
    select distinct on (st.property_id) st.property_id, jsonb_build_object('en', st.title) as titles
    from public.property_source_texts st
    join page on page.id = st.property_id
    where coalesce(st.title, '') <> ''
    order by st.property_id, (st.locale = 'en') desc
  )
  select page.id, page.reference, page.updated_at,
         coalesce(tr.titles, src.titles, '{}'::jsonb)
  from page
  left join tr on tr.property_id = page.id
  left join src on src.property_id = page.id
  order by page.id
$$;

revoke all on function public.sitemap_properties_after(bigint, int) from public;
grant execute on function public.sitemap_properties_after(bigint, int) to anon, authenticated;

-- The page query filters on published homes by id.
create index if not exists properties_sitemap_idx
  on public.properties (id) where published and archived_at is null;
