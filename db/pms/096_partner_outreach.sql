-- 096: partner engine (Bruno, 12 Dec 2026). Every week the PMS finds places near our homes
-- (hotels, restaurants, attractions, notaries, lawyers) in OpenStreetMap, gives each one a
-- preview page from a fixed template, and mails it from bruno@gold-estates.com: 300 mails a
-- month, one reminder after 7 days, stop at a reply, a refusal or the stop list.
-- Public use: neutral guide lists per town ("Hotels in Estepona") and "nearby" on property
-- pages, from public data only (name, address, website, phone; never an e-mail address).
-- Safe to run more than once.

alter table public.link_prospects
  add column if not exists email text,
  add column if not exists lat double precision,
  add column if not exists lng double precision,
  add column if not exists osm_id text,
  add column if not exists found_by text,           -- 'osm', 'hand'
  add column if not exists outreach_step int not null default 0,  -- 0 none, 1 first mail, 2 reminder
  add column if not exists mailed_at timestamptz,
  add column if not exists reminded_at timestamptz,
  add column if not exists replied_at timestamptz,
  add column if not exists outreach_error text;

create unique index if not exists link_prospects_osm_key on public.link_prospects (osm_id) where osm_id is not null;
create index if not exists link_prospects_outreach_idx on public.link_prospects (status, outreach_step, mailed_at);
create index if not exists link_prospects_town_idx on public.link_prospects (page_town, place_type);

-- Lawyers ("advocaat") join the kinds.
alter table public.link_prospects drop constraint if exists link_prospects_kind_check;
alter table public.link_prospects add constraint link_prospects_kind_check
  check (kind in ('partner', 'ontwikkelaar', 'notaris', 'advocaat', 'pers', 'expat', 'vereniging', 'gids', 'overig'));

-- Stop list: addresses or whole domains that never get a mail again (unsubscribe, complaint,
-- "not interested", bounce).
create table if not exists public.outreach_stop (
  value text primary key,             -- 'name@domain.com' or '@domain.com'
  reason text,
  created_at timestamptz not null default now()
);
alter table public.outreach_stop enable row level security;
revoke all on public.outreach_stop from anon;
grant select, insert, update, delete on public.outreach_stop to authenticated;
grant all on public.outreach_stop to service_role;
drop policy if exists "Staff read outreach stop" on public.outreach_stop;
create policy "Staff read outreach stop" on public.outreach_stop
  for select to authenticated using ((select private.is_staff((select auth.uid()))));
drop policy if exists "Editors write outreach stop" on public.outreach_stop;
create policy "Editors write outreach stop" on public.outreach_stop
  for all to authenticated
  using ((select private.is_editor((select auth.uid()))))
  with check ((select private.is_editor((select auth.uid()))));

-- Public: places of one kind in a town (guide pages), public fields only.
create or replace function public.guide_places(_town text, _type text)
returns table (name text, url text, address text, postcode text, phone text,
               lat double precision, lng double precision, slug text, partner boolean)
language sql stable security definer set search_path = public as $$
  select p.name, p.url, p.page_address, p.page_postcode, p.page_phone, p.lat, p.lng,
         case when p.page_status = 'live' then p.page_slug end,
         p.page_status = 'live'
  from public.link_prospects p
  where lower(p.page_town) = lower(_town)
    and (p.place_type = _type or (_type in ('notaris', 'advocaat') and p.kind = _type))
    and p.status <> 'afgewezen'
  order by (p.page_status = 'live') desc, p.name
  limit 60
$$;

-- Public: places near a point (property pages), nearest first, within _km.
create or replace function public.places_near(_lat double precision, _lng double precision,
                                              _km double precision default 8, _limit int default 6)
returns table (name text, place_type text, kind text, url text, town text, km double precision,
               slug text)
language sql stable security definer set search_path = public as $$
  select * from (
    select p.name, p.place_type, p.kind, p.url, p.page_town,
           round((6371 * acos(least(1, cos(radians(_lat)) * cos(radians(p.lat))
             * cos(radians(p.lng) - radians(_lng)) + sin(radians(_lat)) * sin(radians(p.lat)))))::numeric, 1)::double precision as km,
           case when p.page_status = 'live' then p.page_slug end as slug
    from public.link_prospects p
    where p.lat is not null and p.lng is not null and p.status <> 'afgewezen'
      and p.place_type in ('hotel', 'restaurant', 'attractie', 'museum', 'park', 'golf', 'strandclub')
      and p.lat between _lat - _km / 111.0 and _lat + _km / 111.0
  ) x
  where x.km <= _km
  order by (x.slug is not null) desc, x.km
  limit _limit
$$;

-- Public: towns with a guide list per kind (for the sitemap and links from town pages).
create or replace function public.guide_towns()
returns table (town text, region text, place_type text, places bigint)
language sql stable security definer set search_path = public as $$
  select p.page_town, max(p.page_region), coalesce(p.place_type, p.kind), count(*)
  from public.link_prospects p
  where p.page_town is not null and p.status <> 'afgewezen'
    and coalesce(p.place_type, p.kind) in ('hotel', 'restaurant', 'attractie', 'notaris', 'advocaat')
  group by p.page_town, coalesce(p.place_type, p.kind)
  having count(*) >= 3
$$;

revoke all on function public.guide_places(text, text) from public;
revoke all on function public.places_near(double precision, double precision, double precision, int) from public;
revoke all on function public.guide_towns() from public;
grant execute on function public.guide_places(text, text) to anon, authenticated, service_role;
grant execute on function public.places_near(double precision, double precision, double precision, int) to anon, authenticated, service_role;
grant execute on function public.guide_towns() to anon, authenticated, service_role;
