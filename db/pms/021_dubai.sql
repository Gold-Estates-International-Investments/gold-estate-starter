-- =====================================================================
-- Gold Estates PMS — 021: Dubai on the website
--
-- 1. One feed per developer we work with. Their projects are read from the developers' own
--    websites (scripts/dubai-import) and stored like any feed home: country 'ae', province
--    'Dubai', costa = the community (so the region is e.g. "Dubai Hills Estate"), price in
--    EUR. Emaar and Ellington are active; the others follow when their import is ready.
-- 2. search_properties() and region_counts() get the country, so the website can show Spain
--    and Dubai apart (scope "Spain / Both / Dubai" and the departure board).
-- =====================================================================

insert into public.feeds (name, prefix, format, url, active, auto_publish, mediaelx_partner, source_count, notes)
select v.name, v.prefix, 'website'::public.feed_format, v.url, v.active, true, false, 0, v.notes
from (values
  ('Dubai – Emaar', 'DXB-EMR', 'https://www.emaar.com/en/properties', true, 'Projects from emaar.com (scripts/dubai-import).'),
  ('Dubai – Ellington', 'DXB-ELL', 'https://ellingtonproperties.ae/en/property-for-sale', true, 'Projects from ellingtonproperties.ae; prices on request.'),
  ('Dubai – DAMAC', 'DXB-DMC', 'https://www.damacproperties.com/en/projects/', false, 'Import still to be built.'),
  ('Dubai – Sobha', 'DXB-SBH', 'https://www.sobharealty.com', false, 'Site blocks automated visitors; ask Sobha for a broker feed.'),
  ('Dubai – Binghatti', 'DXB-BNG', 'https://www.binghatti.com/en', false, 'Import still to be built.'),
  ('Dubai – Samana', 'DXB-SMN', 'https://www.samanadevelopers.com/projects', false, 'Import still to be built.'),
  ('Dubai – Imtiaz', 'DXB-IMZ', 'https://imtiaz.ae', false, 'Import still to be built.'),
  ('Dubai – Danube', 'DXB-DNB', 'https://danubeproperties.com', false, 'Import still to be built.'),
  ('Dubai – Beyond', 'DXB-BYD', 'https://beyonddevelopments.ae/our-portfolio', false, 'Import still to be built.')
) as v(name, prefix, url, active, notes)
where not exists (select 1 from public.feeds f where f.prefix = v.prefix);

-- ---------------------------------------------------------------- search with country
drop function if exists public.search_properties(text, text, text[], int, numeric, numeric, text,
  boolean, boolean, boolean, text, boolean, boolean, text, int, int);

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

drop function if exists public.region_counts();
create or replace function public.region_counts()
returns table (region text, homes bigint, country_code text)
language sql
stable
set search_path = public
as $$
  select p.region, count(*), min(p.country_code)
  from public.properties p
  where p.published and p.archived_at is null and not p.sold
    and coalesce(p.show_in_listing, true) and p.region is not null
  group by p.region
  order by count(*) desc
$$;

revoke all on function public.search_properties(text, text, text[], int, numeric, numeric, text,
  boolean, boolean, boolean, text, boolean, boolean, text, int, int, text) from public;
grant execute on function public.search_properties(text, text, text[], int, numeric, numeric, text,
  boolean, boolean, boolean, text, boolean, boolean, text, int, int, text)
  to anon, authenticated, service_role;
revoke all on function public.region_counts() from public;
grant execute on function public.region_counts() to anon, authenticated, service_role;
