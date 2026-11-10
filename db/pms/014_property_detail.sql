-- =====================================================================
-- Gold Estates PMS — 014: property detail page for the website
-- (split from 013, which was applied before this function was added)
-- =====================================================================

-- ---------------------------------------------------------------------
-- Property detail page: everything the website shows for one home, as one JSON document.
-- Published homes only (row level security applies; security invoker). Sold homes are
-- returned too (the page then says so); archived homes are not.
-- ---------------------------------------------------------------------
create or replace function public.property_detail(_reference text, _locale text default 'en')
returns jsonb
language sql
stable
set search_path = public
as $$
  select jsonb_build_object(
    'id', p.id,
    'reference', p.reference,
    'region', p.region,
    'province', p.province,
    'town', p.town,
    'area', p.area,
    'lat', p.lat,
    'lng', p.lng,
    'type_code', pt.code,
    'type_name', coalesce(pt.name_i18n ->> _locale, pt.name_i18n ->> 'en', pt.code),
    'condition', p.condition::text,
    'price', p.price,
    'price_previous', p.price_previous,
    'bedrooms', p.bedrooms,
    'bathrooms', p.bathrooms,
    'built_m2', p.built_m2,
    'plot_m2', p.plot_m2,
    'terrace_m2', p.terrace_m2,
    'solarium_m2', p.solarium_m2,
    'floor', p.floor,
    'pool', p.pool,
    'parking', p.parking,
    'energy', p.energy_consumption,
    'delivery_date', p.delivery_date,
    'year_built', p.year_built,
    'sold', p.sold,
    'reserved', p.reserved,
    'nearby', p.nearby,
    'project', (select pr.name from public.projects pr where pr.id = p.project_id),
    'text', (
      select jsonb_build_object(
        'locale', t.locale, 'title', t.title, 'description', t.description,
        'seo_title', t.seo_title, 'seo_description', t.seo_description)
      from public.property_translations t
      where t.property_id = p.id and coalesce(t.title, '') <> ''
      order by (t.locale = _locale) desc, (t.locale = 'en') desc
      limit 1
    ),
    'titles', (
      select coalesce(jsonb_object_agg(t.locale, t.title), '{}'::jsonb)
      from public.property_translations t
      where t.property_id = p.id and coalesce(t.title, '') <> ''
    ),
    'images', (
      select coalesce(jsonb_agg(
        jsonb_build_object('url', i.source_url, 'path', i.storage_path) order by i.position), '[]'::jsonb)
      from public.property_images i
      where i.property_id = p.id and not i.hidden
    ),
    'features', (
      select coalesce(jsonb_agg(distinct coalesce(f.name_i18n ->> _locale, f.name_i18n ->> 'en', f.code)), '[]'::jsonb)
      from public.property_features pf
      join public.features f on f.id = pf.feature_id
      where pf.property_id = p.id
        and f.code !~ '^(useable-build-space|beach)-[0-9]'
    )
  )
  from public.properties p
  left join public.property_types pt on pt.id = p.type_id
  where lower(p.reference) = lower(_reference)
    and p.published and p.archived_at is null
  limit 1
$$;

create index if not exists properties_reference_lower_idx on public.properties (lower(reference));

revoke all on function public.property_detail(text, text) from public;
grant execute on function public.property_detail(text, text) to anon, authenticated, service_role;
