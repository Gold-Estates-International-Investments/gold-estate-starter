-- 040: Sold and withdrawn homes keep their page (search engines and AI assistants).
--
-- A home that leaves its feed is archived; until now its page then gave "not found". From now
-- on every home that was online keeps its page, with a clear message ("sold" / "no longer
-- available") and a way to similar homes for sale. Such homes stay out of the lists and the
-- search (unchanged). Homes taken offline in the PMS (published = false) stay hidden.
-- Old-website links to such a home now lead to its own page.
-- Safe to run more than once.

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
    and p.published
    and coalesce(st.title, '') <> ''
  order by (st.locale = 'en') desc
  limit 1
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
    -- No longer in the feed (sold or withdrawn): the page stays, with a message.
    'gone', p.archived_at is not null,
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
    and p.published
  limit 1
$$;

create or replace function public.legacy_property(_mediaelx_id bigint)
returns table (reference text, town text, region text, sold boolean)
language sql
stable
security definer
set search_path = public
as $$
  select
    case when p.published then p.reference end,
    p.town,
    p.region,
    p.sold or p.archived_at is not null
  from public.properties p
  where p.mediaelx_id = _mediaelx_id
     or p.id = (select m.property_id from public.legacy_property_map m where m.mediaelx_id = _mediaelx_id)
  order by (p.mediaelx_id = _mediaelx_id) desc nulls last
  limit 1
$$;

revoke all on function public.legacy_property(bigint) from public;
grant execute on function public.legacy_property(bigint) to anon, authenticated;
