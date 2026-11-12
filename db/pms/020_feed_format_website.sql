-- =====================================================================
-- Gold Estates PMS — 020: a feed type for projects read from developer websites (Dubai).
-- Kept in its own file: Postgres only lets a new enum value be used after this is committed.
-- =====================================================================
alter type public.feed_format add value if not exists 'website';
