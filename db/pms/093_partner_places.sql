-- 093: partner pages as places (PMS → SEO & Content → Links, src/components/partners/partner-page.tsx).
-- A partner page can now present a place our clients visit: a hotel to stay during viewings, and
-- later restaurants, attractions, parks, museums. Per page:
--   place_type        hotel, restaurant, attractie, park, museum, golf, strandclub or overig
--                     (empty = an organisation such as a notary; decides the schema.org type)
--   page_region       region key from src/lib/areas.ts ("costa-del-sol"): link to that region
--   page_town         town name as on the town pages ("Estepona"): link to "Nieuwbouw in …"
--   page_address      street and number ("Av. del Carmen 99")
--   page_postcode     postcode ("29680")
--   page_phone        phone in international form ("+34 952 79 00 40")
--   page_video_url    YouTube link of our interview, once filmed
--   page_video_soon   show "video interview coming soon" while there is no video yet
--   page_photos       [{ "url": "...", "alt": "..." }]; an entry without url is a placeholder
-- The region and town fields are also the base for a later overview of hotels (and other places)
-- per town, and for a member card with advantages at these places.
-- Safe to run more than once.

alter table public.link_prospects
  add column if not exists place_type text,
  add column if not exists page_region text,
  add column if not exists page_town text,
  add column if not exists page_address text,
  add column if not exists page_postcode text,
  add column if not exists page_phone text,
  add column if not exists page_video_url text,
  add column if not exists page_video_soon boolean not null default false,
  add column if not exists page_photos jsonb not null default '[]'::jsonb;

do $$ begin
  alter table public.link_prospects add constraint link_prospects_place_type_check
    check (place_type is null or place_type in
      ('hotel', 'restaurant', 'attractie', 'park', 'museum', 'golf', 'strandclub', 'overig'));
exception when duplicate_object then null; end $$;

do $$ begin
  alter table public.link_prospects add constraint link_prospects_page_photos_check
    check (jsonb_typeof(page_photos) = 'array');
exception when duplicate_object then null; end $$;

create index if not exists link_prospects_place_idx
  on public.link_prospects (place_type, page_region, page_town) where place_type is not null;

-- One partner page: live ones for everybody, a concept only with its preview token.
create or replace function public.partner_page(_slug text, _token uuid default null)
returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'slug', p.page_slug, 'locale', coalesce(p.page_locale, 'nl'), 'status', p.page_status,
    'name', p.name, 'url', p.url, 'kind', p.kind, 'market', p.market,
    'title', coalesce(nullif(p.page_title, ''), p.name),
    'intro', p.page_intro, 'body', p.page_body, 'logo', p.page_logo_url,
    'placeType', p.place_type, 'region', p.page_region, 'town', p.page_town,
    'address', p.page_address, 'postcode', p.page_postcode, 'phone', p.page_phone,
    'video', p.page_video_url, 'videoSoon', p.page_video_soon, 'photos', p.page_photos,
    'updated', p.updated_at)
  from public.link_prospects p
  where p.page_slug = _slug
    and (p.page_status = 'live' or (p.page_status = 'concept' and _token is not null and p.page_token = _token))
  limit 1
$$;

-- All live partner pages (the /partners overview and the sitemap), now with type and town.
drop function if exists public.partner_pages();
create function public.partner_pages()
returns table (slug text, locale text, name text, kind text, market text, title text, intro text,
               logo text, updated timestamptz, place_type text, region text, town text)
language sql stable security definer set search_path = public as $$
  select p.page_slug, coalesce(p.page_locale, 'nl'), p.name, p.kind, p.market,
         coalesce(nullif(p.page_title, ''), p.name), p.page_intro, p.page_logo_url, p.updated_at,
         p.place_type, p.page_region, p.page_town
  from public.link_prospects p
  where p.page_status = 'live' and p.page_slug is not null
  order by p.name
$$;

revoke all on function public.partner_page(text, uuid) from public;
revoke all on function public.partner_pages() from public;
grant execute on function public.partner_page(text, uuid) to anon, authenticated, service_role;
grant execute on function public.partner_pages() to anon, authenticated, service_role;

notify pgrst, 'reload schema';
