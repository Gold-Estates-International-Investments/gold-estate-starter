-- 041: Only new builds from the feeds (no resale), switchable per feed in PMS → Feeds.
--
-- * feeds.new_build_only (default on): the nightly import skips resale homes of that feed.
--   Resale homes already imported leave the website at the next import; their page stays
--   (marked "no longer available", see 040), so nothing is lost for search engines.
-- * Own homes (Mediaelx / entered in the PMS) are never touched.
-- Safe to run more than once.

alter table public.feeds
  add column if not exists new_build_only boolean not null default true;
