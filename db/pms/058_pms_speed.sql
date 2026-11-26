-- 058: a faster PMS.
-- 1. pms_dashboard(): every figure of the PMS overview in one question (instead of five), with
--    the feeds. One pass over properties; exact figures (cheap at this size, and an estimate
--    would show wrong numbers on the tiles).
-- 2. Indexes for the filters and the sortable columns of PMS → Panden, and for searching on
--    (part of) a reference or place name.
-- Safe to run more than once.

create or replace function public.pms_dashboard()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  _out jsonb;
begin
  if not private.is_staff(auth.uid()) then
    raise exception 'Geen toegang' using errcode = '42501';
  end if;
  select jsonb_build_object(
    'total', count(*),
    'published', count(*) filter (where published and archived_at is null),
    'featured', count(*) filter (where featured),
    'archived', count(*) filter (where archived_at is not null),
    'feeds', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', f.id, 'name', f.name, 'prefix', f.prefix, 'active', f.active,
        'last_run_at', f.last_run_at, 'last_status', f.last_status, 'last_count', f.last_count
      ) order by f.name)
      from public.feeds f
    ), '[]'::jsonb)
  )
  into _out
  from public.properties;
  return _out;
end;
$$;
revoke all on function public.pms_dashboard() from public, anon;
grant execute on function public.pms_dashboard() to authenticated, service_role;

-- Filters of the overview and of Panden.
create index if not exists pms_properties_featured_idx on public.properties (updated_at desc)
  where featured;
create index if not exists pms_properties_archived_idx on public.properties (archived_at)
  where archived_at is not null;
create index if not exists pms_properties_online_idx on public.properties (updated_at desc)
  where published and archived_at is null;
create index if not exists pms_properties_source_idx on public.properties (source, updated_at desc);

-- Sortable columns of Panden (price, town, type and updated_at have one since 001).
create index if not exists pms_properties_bedrooms_idx on public.properties (bedrooms);
create index if not exists pms_properties_built_idx on public.properties (built_m2);
create index if not exists pms_properties_reference_idx on public.properties (reference);

-- Search on part of a reference or place ("i7383", "joyosa"): trigram indexes.
-- (pg_trgm lives in the "extensions" schema on Supabase; found wherever it was installed.)
create extension if not exists pg_trgm with schema extensions;
set search_path = public, extensions;
create index if not exists pms_properties_reference_trgm_idx on public.properties
  using gin (reference gin_trgm_ops);
create index if not exists pms_properties_legacy_ref_trgm_idx on public.properties
  using gin (legacy_reference gin_trgm_ops);
create index if not exists pms_properties_town_trgm_idx on public.properties
  using gin (town gin_trgm_ops);
create index if not exists pms_properties_area_trgm_idx on public.properties
  using gin (area gin_trgm_ops);

reset search_path;
analyze public.properties;
