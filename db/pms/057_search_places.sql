-- 057: search by town. The website recognises every town and zone in the database
-- ("Villajoyosa", "Callao Salvaje", "Mutxamel", "Marbella" ...) and searches in that town; with
-- nothing for sale there, in the nearest towns (src/lib/places.server.ts).
-- 1. site_places(): every town and zone of the published homes (also sold ones, so an old
--    link still finds its place), with its region, the homes for sale and a centre point.
-- 2. search_properties() gets _towns: homes in any of these towns or zones.
-- Safe to run more than once.

create or replace function public.site_places()
returns table (
  name text, kind text, country_code text, region text, town text,
  available bigint, lat double precision, lng double precision
)
language sql
stable
security definer
set search_path = public
as $$
  with homes as (
    select p.town, p.area, p.country_code, p.region,
           (not p.sold and coalesce(p.show_in_listing, true)) as for_sale,
           p.lat::double precision as lat, p.lng::double precision as lng
    from public.properties p
    where p.published and p.archived_at is null
  ),
  named as (
    select trim(town) as name, 'town'::text as kind, country_code, region, trim(town) as town,
           for_sale, lat, lng
    from homes where nullif(trim(coalesce(town, '')), '') is not null
    union all
    select trim(area), 'area', country_code, region, trim(town), for_sale, lat, lng
    from homes where nullif(trim(coalesce(area, '')), '') is not null
  )
  select name, kind, country_code, max(region), max(town),
         count(*) filter (where for_sale),
         avg(lat) filter (where lat between -90 and 90 and lat <> 0),
         avg(lng) filter (where lng between -180 and 180 and lng <> 0)
  from named
  group by name, kind, country_code
$$;
revoke all on function public.site_places() from public;
grant execute on function public.site_places() to anon, authenticated, service_role;

-- Same as 022, plus _towns (the old version is replaced, so there is one function).
drop function if exists public.search_properties(text, text, text[], int, numeric, numeric, text, boolean, boolean, boolean, text, boolean, boolean, text, int, int, text);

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
  _country text default null,         -- 'es' | 'ae' | null (both)
  _towns text[] default null          -- homes in any of these towns or zones (exact names)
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
      and (_towns is null or trim(p.town) = any (_towns) or trim(p.area) = any (_towns))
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

revoke all on function public.search_properties(text, text, text[], int, numeric, numeric, text, boolean, boolean, boolean, text, boolean, boolean, text, int, int, text, text[]) from public;
grant execute on function public.search_properties(text, text, text[], int, numeric, numeric, text, boolean, boolean, boolean, text, boolean, boolean, text, int, int, text, text[])
  to anon, authenticated, service_role;
