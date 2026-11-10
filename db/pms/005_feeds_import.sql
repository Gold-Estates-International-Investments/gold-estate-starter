-- =====================================================================
-- Gold Estates PMS — 005: partner feeds and the import
--
-- * feeds: counts and status shown in the PMS, the partner name used in
--   Mediaelx (to recover original property IDs) and notes.
-- * properties: a fingerprint of the feed data, so the nightly import only
--   sends properties that changed.
-- * All partner feeds from Mediaelx (read on 2026-11-10). Feeds that are
--   empty or no longer updated are stored inactive, with their URL kept.
-- =====================================================================

alter table public.feeds
  add column if not exists mediaelx_partner text,
  add column if not exists source_count int,
  add column if not exists source_latest_date date,
  add column if not exists source_checked_at timestamptz,
  add column if not exists last_error text,
  add column if not exists notes text;

alter table public.properties
  add column if not exists feed_hash text,
  add column if not exists feed_seen_at timestamptz,
  add column if not exists costa text,
  add column if not exists postal_code text;

create index if not exists properties_feed_idx on public.properties (feed_id, archived_at);

-- Partner feeds. Inserted only when a feed with the same name does not exist yet.
insert into public.feeds (name, prefix, format, url, active, auto_publish, mediaelx_partner, source_count, notes)
select v.name, v.prefix, v.format::public.feed_format, v.url, v.active, true, v.partner, v.cnt, v.notes
from (values
  ('REDSP Costa Blanca', 'GE', 'redsp',
   'https://xml.redsp.net/file/315/23b970z0551/general-zone-1.xml', true,
   'REDSP Costa Blanca', 1061, null),
  ('RedSP Costa del Sol', 'CL', 'redsp',
   'https://xml.redsp.net/file/315/23b970z0551/general-zone-2.xml', true,
   'RedSP Costa del Sol', 223, null),
  ('MetaInmo Alicante', 'MI', 'kyero',
   'https://spain.metainmo.com/storage/feeds/kyero/d1b73d57-5fcb-4c31-8296-737a37490e0c.xml', true,
   'MetaInmo Alicante', 1546, null),
  ('MetaInmo Málaga', 'MI', 'kyero',
   'https://spain.metainmo.com/storage/feeds/kyero/476329ca-da88-492f-a4fa-48d39bf0713a.xml', true,
   'MetaInmo Malaga', 4147, null),
  ('MetaInmo Murcia', 'MI', 'kyero',
   'https://spain.metainmo.com/storage/feeds/kyero/588a62ce-97dc-4c55-bf3e-2f8a7d94beb4.xml', true,
   'MetaInmo Murcia', 349, null),
  ('REDSP Costa Blanca Especial', 'GEE', 'redsp',
   'https://xml.redsp.net/file/315/23b970z0551/special-zone-1.xml', false,
   'REDSP Costa Blanca Especial', 0, 'Feed is leeg sinds de controle van 10-11-2026. Navragen bij REDSP.'),
  ('RedSP Costa del Sol Especial', 'CLE', 'redsp',
   'https://xml.redsp.net/file/315/23b970z0551/special-zone-2.xml', false,
   'RedSP Costa del Sol Especial', 0, 'Feed is leeg sinds de controle van 10-11-2026. Navragen bij REDSP.'),
  ('REDSP+', 'GE2', 'kyero',
   'https://www.redsp.net/220/47618pmh27r/export.xml', false,
   'REDSP+', 0, 'Feed is leeg sinds de controle van 10-11-2026. Navragen bij REDSP.'),
  ('Habihub Costa Blanca', 'GEH1', 'kyero',
   'https://medianewbuild.com/file/hh-media-bucket/agencies/feed.xml', false,
   'Habihub Costa Blanca', 968, 'Bevroren kopie: inhoud niet gewijzigd sinds 07-08-2024. Nieuwe feed-URL vragen bij Habihub.')
) as v(name, prefix, format, url, active, partner, cnt, notes)
where not exists (select 1 from public.feeds f where f.name = v.name);

-- The Mediaelx Kyero export is only used once, for Gold Estates' own projects.
update public.feeds
set notes = 'Eenmalige bron voor de eigen projecten (ICONIC, Pure Sea, Gran Mirador, Blue Line). Niet nachtelijk importeren.',
    active = false
where name = 'Mediaelx export (Kyero)';
