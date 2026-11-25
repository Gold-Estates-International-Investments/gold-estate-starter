-- 049: Sitemaps that Google can always read.
-- 1. sitemap_properties_after (048) looks up the titles per home through the primary key
--    (lateral), so the database never reads the whole texts table (with 1000 homes per page it
--    did, and hit the 3-second limit for public requests).
-- 2. sitemap_files keeps the finished sitemaps. The site serves them from here at once; the
--    nightly import (action "sitemaps_refresh") and any miss rebuild them.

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

create table if not exists public.sitemap_files (
  name text primary key,
  xml text not null,
  urls int not null default 0,
  built_at timestamptz not null default now()
);
alter table public.sitemap_files enable row level security;
revoke all on public.sitemap_files from anon, authenticated;
grant select on public.sitemap_files to anon, authenticated;
drop policy if exists "Anyone reads sitemaps" on public.sitemap_files;
create policy "Anyone reads sitemaps" on public.sitemap_files for select to anon, authenticated
  using (true);
