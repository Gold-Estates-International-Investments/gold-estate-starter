-- =====================================================================
-- Gold Estates PMS — 013: website search
--
-- 1. properties.region: the region the website shows and filters on ("Costa Blanca North",
--    "Costa del Sol", …). Most feeds leave "costa" empty, so it is derived from costa,
--    province and town by private.region_for(), kept up to date by a trigger.
-- 2. public.search_properties(): one fast query for the website (homepage selection, AI
--    search results and the listings page): filters, sea / golf / pool, sorting, paging,
--    the title in the visitor's language and the main photo. Only published, unarchived,
--    unsold homes (sold only on request), never units hidden from "all properties".
-- 3. public.region_counts(): number of homes per region (departure board).
-- =====================================================================

create or replace function private.region_for(_costa text, _province text, _town text)
returns text
language sql
immutable
set search_path = public
as $$
  select case
    when _costa ilike 'costa blanca north%' then 'Costa Blanca North'
    when _costa ilike 'costa blanca south%' then 'Costa Blanca South'
    when _costa ilike 'costa calida%' then 'Costa Calida'
    when _costa ilike 'costa del sol%' then 'Costa del Sol'
    when _costa ilike 'costa de almeria%' then 'Costa de Almeria'
    when _costa ilike 'costa tropical%' then 'Costa Tropical'
    when _costa ilike 'costa de valencia%' then 'Costa de Valencia'
    when _province ilike any (array['m_laga', 'c_diz']) then 'Costa del Sol'
    when _province ilike 'granada' then 'Costa Tropical'
    when _province ilike 'murcia' then 'Costa Calida'
    when _province ilike 'almer_a' then 'Costa de Almeria'
    when _province ilike any (array['tenerife', '%santa cruz%']) then 'Costa de Tenerife'
    when _province ilike 'valencia' then 'Costa de Valencia'
    when _province ilike 'alicante' then
      case
        when lower(coalesce(_town, '')) ~ (
          'finestrat|villajoyosa|vila joiosa|calpe|calp|polop|verger|benidorm|benitachell|'
          || 'poble nou de benitatxell|benissa|nucia|altea|denia|dénia|alfaz|alfas|alfàs|j[aá]vea|'
          || 'x[aà]bia|moraira|teulada|campello|mutxamel|muchamiel|relleu|pe[nñ]aguila|confrides|'
          || 'll[ií]ber|pedreguer|busot|orba|gata de gorgos|sella|guadalest|benimantell|t[aà]rbena|'
          || 'alcalal[ií]|jal[oó]n|xal[oó]|ondara|els poblets|el vergel|beniarbeig|benidoleig|'
          || 'sant joan d.alacant|san juan de alicante|^alicante|^alacant'
        ) then 'Costa Blanca North'
        else 'Costa Blanca South'
      end
    else coalesce(nullif(_costa, ''), nullif(_province, ''))
  end
$$;

alter table public.properties add column if not exists region text;

create or replace function private.set_property_region()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.region := private.region_for(new.costa, new.province, new.town);
  return new;
end
$$;

drop trigger if exists properties_set_region on public.properties;
create trigger properties_set_region
  before insert or update of costa, province, town on public.properties
  for each row execute function private.set_property_region();

update public.properties set region = private.region_for(costa, province, town);

create index if not exists properties_region_idx
  on public.properties (region) where published and archived_at is null;
create index if not exists properties_featured_idx
  on public.properties (featured, updated_at desc) where published and archived_at is null;
create index if not exists property_features_by_feature_idx
  on public.property_features (feature_id, property_id);

-- ---------------------------------------------------------------------
-- Website search
-- ---------------------------------------------------------------------
create or replace function public.search_properties(
  _locale text default 'en',
  _region text default null,
  _types text[] default null,        -- property_types.code values
  _min_beds int default null,
  _max_price numeric default null,
  _min_price numeric default null,
  _condition text default null,      -- 'new_build' | 'resale'
  _sea boolean default false,
  _golf boolean default false,
  _pool boolean default false,
  _town text default null,
  _featured_only boolean default false,
  _include_sold boolean default false,
  _sort text default 'match',        -- 'match' | 'price_asc' | 'price_desc' | 'newest'
  _limit int default 24,
  _offset int default 0
)
returns table (
  id bigint,
  reference text,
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
    pg.id, pg.reference, pg.region, pg.town, pg.area,
    pt.code, pg.condition::text,
    coalesce(
      (select t.title from public.property_translations t
        where t.property_id = pg.id and t.locale = _locale and t.title <> ''),
      (select t.title from public.property_translations t
        where t.property_id = pg.id and t.locale = 'en' and t.title <> ''),
      (select t.title from public.property_translations t
        where t.property_id = pg.id and t.title <> '' limit 1)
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

-- Homes per region for the departure board.
create or replace function public.region_counts()
returns table (region text, homes bigint)
language sql
stable
set search_path = public
as $$
  select p.region, count(*)
  from public.properties p
  where p.published and p.archived_at is null and not p.sold
    and coalesce(p.show_in_listing, true) and p.region is not null
  group by p.region
  order by count(*) desc
$$;

-- Security invoker: row level security still applies (anonymous visitors only ever see
-- published homes); the website calls these from the server.
revoke all on function public.search_properties(text, text, text[], int, numeric, numeric, text,
  boolean, boolean, boolean, text, boolean, boolean, text, int, int) from public;
grant execute on function public.search_properties(text, text, text[], int, numeric, numeric, text,
  boolean, boolean, boolean, text, boolean, boolean, text, int, int)
  to anon, authenticated, service_role;
revoke all on function public.region_counts() from public;
grant execute on function public.region_counts() to anon, authenticated, service_role;
revoke all on function private.region_for(text, text, text) from public;
grant execute on function private.region_for(text, text, text) to anon, authenticated, service_role;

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
