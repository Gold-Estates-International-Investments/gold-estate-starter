-- 028: Sitemap for search engines (/sitemap.xml).
--
-- Every home that is online, with its title per language (for the address) and the date it
-- last changed. Paged (PostgREST returns at most 1000 rows per call). Only public data.
-- Safe to run more than once.

create or replace function public.sitemap_properties(_offset int default 0, _limit int default 1000)
returns table (reference text, updated_at timestamptz, titles jsonb)
language sql
stable
security definer
set search_path = public
as $$
  select
    p.reference,
    p.updated_at,
    coalesce(
      (select jsonb_object_agg(t.locale, t.title) from public.property_translations t
        where t.property_id = p.id and coalesce(t.title, '') <> ''),
      (select jsonb_build_object('en', st.title) from private.source_text(p.id) st),
      '{}'::jsonb
    )
  from public.properties p
  where p.published and p.archived_at is null
  order by p.id
  offset greatest(_offset, 0)
  limit least(greatest(_limit, 1), 1000)
$$;

revoke all on function public.sitemap_properties(int, int) from public;
grant execute on function public.sitemap_properties(int, int) to anon, authenticated;
