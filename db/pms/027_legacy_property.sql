-- 027: Redirects from the old website (Mediaelx) to the new one.
--
-- Old home pages look like /woning/57/villa/nieuwbouw/spanje/alicante/polop/pau1/, where 57 is
-- the Mediaelx number (properties.mediaelx_id). The website looks the number up here and sends
-- the visitor (and Google) with a permanent redirect to the home's new page; a home that is
-- no longer online goes to similar homes in its town or region.
--
-- Security: only the reference of a home that is online is returned; for any other home just
-- its town and region (already public on the old site). Safe to run more than once.

create or replace function public.legacy_property(_mediaelx_id bigint)
returns table (reference text, town text, region text)
language sql
stable
security definer
set search_path = public
as $$
  select
    case when p.published and p.archived_at is null then p.reference end,
    p.town,
    p.region
  from public.properties p
  where p.mediaelx_id = _mediaelx_id
  limit 1
$$;

revoke all on function public.legacy_property(bigint) from public;
grant execute on function public.legacy_property(bigint) to anon, authenticated;
