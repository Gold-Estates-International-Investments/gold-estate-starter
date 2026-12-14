-- 099: photos from Google Places on the guide pages (Bruno, 14 Dec 2026), next to the free
-- Wikimedia Commons photos. Google's terms: the place id may be kept; the photo address and its
-- author only up to 30 days, so the nightly job (scripts/pms-import/place-pages.mjs) refreshes
-- them every 25 days. Always shown with the author's name and "Google Maps".
-- Safe to run more than once.

alter table public.link_prospects
  add column if not exists google_place_id text,
  add column if not exists image_source text,          -- 'wikimedia' | 'google'
  add column if not exists image_fetched_at timestamptz;

create index if not exists link_prospects_google_photo_idx
  on public.link_prospects (image_source, image_fetched_at) where image_source = 'google';
