-- =====================================================================
-- Gold Estates PMS — 022: show homes that are not rewritten yet
--
-- The website shows the AI-rewritten titles and texts. A home that is waiting for its
-- rewrite (e.g. the new Dubai projects) now shows the name and text from its source in the
-- meantime, instead of no title. As soon as the rewrite is saved, it takes over by itself.
-- (Same functions as 014 and 021, with this fallback added; the source texts table itself stays
-- staff-only.)
-- =====================================================================

-- Source title/text of a published home, for visitors (the source texts table itself stays
-- staff-only). English first.
create or replace function private.source_text(_property_id bigint)
returns table (locale text, title text, description text)
language sql
stable
security definer
set search_path = public
as $$
  select st.locale, st.title, st.description
  from public.property_source_texts st
  join public.properties p on p.id = st.property_id
  where st.property_id = _property_id
    and p.published and p.archived_at is null
    and coalesce(st.title, '') <> ''
    order by (st.locale = 'en') desc
    limit 1
$$;
revoke all on function private.source_text(bigint) from public;
grant execute on function private.source_text(bigint) to anon, authenticated, service_role;

create or replace function public.search_properties(
  _locale text default 'en',
  _region text default null,
  _types text[] default null,
  _min_beds int default null,
  _max_price numeric default null,
  _min_price numeric default null,
  _condition text default null,
  _sea boolean default false,
  _golf boolean default false,
  _pool boolean default false,
  _town text default null,
  _featured_only boolean default false,
  _include_sold boolean default false,
  _sort text default 'match',
  _limit int default 24,
  _offset int default 0,
  _country text default null          -- 'es' | 'ae' | null (both)
)
returns table (
  id bigint,
  reference text,
  country_code text,
  region text,
  town text,
  area text,
  type_code text,
  condition text,
  title text,
  built_m2 numeric,
  bedrooms int,
  bathrooms int,
  price numeric,
  featured boolean,
  sold boolean,
  reserved boolean,
  sea boolean,
  golf boolean,
  pool boolean,
  image_url text,
  image_path text,
  total bigint
)
language sql
stable
set search_path = public
as $$
  with base as (
    select p.*,
      exists (
        select 1 from public.property_features pf
        where pf.property_id = p.id
          and pf.feature_id in (
            select f.id from public.features f
            where f.code in ('vistas-al-mar', 'views-sea', 'sea-views', 'first-line-to-the-sea')
          )
      ) or coalesce(p.distance_beach_m, 99999) <= 500 as has_sea,
      exists (
        select 1 from public.property_features pf
        where pf.property_id = p.id
          and pf.feature_id in (
            select f.id from public.features f
            where f.code in ('golf', 'near-golf-golf-resort-property', 'golf-course', 'views-of-the-golf')
          )
      ) or coalesce(p.distance_golf_m, 99999) <= 2000 as has_golf,
      (nullif(trim(coalesce(p.pool, '')), '') is not null and lower(p.pool) not in ('no', 'none', 'false', '0'))
      or exists (
        select 1 from public.property_features pf
        where pf.property_id = p.id
          and pf.feature_id in (
            select f.id from public.features f
            where f.code in ('communal-pool', 'private-pool', 'swimming-pool', 'community-pool',
                             'indoor-swimming-pool', 'heated-pool')
          )
      ) as has_pool
    from public.properties p
    left join public.property_types pt on pt.id = p.type_id
    where p.published
      and p.archived_at is null
      and coalesce(p.show_in_listing, true)
      and (_country is null or p.country_code = _country)
      and (_include_sold or not p.sold)
      and (not _featured_only or p.featured)
      and (_region is null or p.region = _region)
      and (_types is null or pt.code = any (_types))
      and (_min_beds is null or p.bedrooms >= _min_beds)
      and (_max_price is null or p.price <= _max_price)
      and (_min_price is null or p.price >= _min_price)
      and (_condition is null or p.condition::text = _condition)
      and (_town is null or p.town ilike '%' || _town || '%' or p.area ilike '%' || _town || '%')
  ),
  filtered as (
    select * from base
    where (not _sea or has_sea) and (not _golf or has_golf) and (not _pool or has_pool)
  ),
  page as (
    select f.*, count(*) over () as total
    from filtered f
    order by
      case when _sort = 'price_asc' then f.price end asc nulls last,
      case when _sort = 'price_desc' then f.price end desc nulls last,
      case when _sort = 'match' then f.featured end desc,
      f.updated_at desc,
      f.id desc
    limit greatest(1, least(_limit, 100))
    offset greatest(0, _offset)
  )
  select
    pg.id, pg.reference, pg.country_code, pg.region, pg.town, pg.area,
    pt.code, pg.condition::text,
    coalesce(
      (select t.title from public.property_translations t
        where t.property_id = pg.id and t.locale = _locale and t.title <> ''),
      (select t.title from public.property_translations t
        where t.property_id = pg.id and t.locale = 'en' and t.title <> ''),
      (select t.title from public.property_translations t
        where t.property_id = pg.id and t.title <> '' limit 1),
      -- Not rewritten yet (e.g. a new Dubai project): the name from the source.
      (select st.title from private.source_text(pg.id) st)
    ),
    pg.built_m2, pg.bedrooms::int, pg.bathrooms::int, pg.price,
    pg.featured, pg.sold, pg.reserved,
    pg.has_sea, pg.has_golf, pg.has_pool,
    img.source_url, img.storage_path,
    pg.total
  from page pg
  left join public.property_types pt on pt.id = pg.type_id
  left join lateral (
    select i.source_url, i.storage_path
    from public.property_images i
    where i.property_id = pg.id and not i.hidden
    order by i.position
    limit 1
  ) img on true
  order by
    case when _sort = 'price_asc' then pg.price end asc nulls last,
    case when _sort = 'price_desc' then pg.price end desc nulls last,
    case when _sort = 'match' then pg.featured end desc,
    pg.updated_at desc,
    pg.id desc
$$;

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
    'text', coalesce(
      (
        select jsonb_build_object(
          'locale', t.locale, 'title', t.title, 'description', t.description,
          'seo_title', t.seo_title, 'seo_description', t.seo_description)
        from public.property_translations t
        where t.property_id = p.id and coalesce(t.title, '') <> ''
        order by (t.locale = _locale) desc, (t.locale = 'en') desc
        limit 1
      ),
      -- Not rewritten yet: the source text, as plain paragraphs.
      (
        select jsonb_build_object(
          'locale', st.locale, 'title', st.title,
          'description', '<p>' || replace(replace(replace(coalesce(st.description, ''), '&', '&amp;'), '<', '&lt;'), E'\n\n', '</p><p>') || '</p>',
          'seo_title', null, 'seo_description', null, 'source', true)
        from private.source_text(p.id) st
      )
    ),
    'titles', coalesce(
      (select jsonb_object_agg(t.locale, t.title) from public.property_translations t
        where t.property_id = p.id and coalesce(t.title, '') <> ''),
      (select jsonb_build_object('en', st.title) from private.source_text(p.id) st),
      '{}'::jsonb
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