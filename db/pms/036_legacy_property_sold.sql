-- 036: Old-website redirects also tell whether a home was sold.
--
-- A visitor who follows an old link to a home that is no longer online lands on similar homes
-- in the same town, with a message: "this home has been sold" when the PMS knows it was sold,
-- otherwise "this home is no longer available". Same lookup as 027/029, one extra column.
-- Safe to run more than once.

drop function if exists public.legacy_property(bigint);

create function public.legacy_property(_mediaelx_id bigint)
returns table (reference text, town text, region text, sold boolean)
language sql
stable
security definer
set search_path = public
as $$
  select
    case when p.published and p.archived_at is null then p.reference end,
    p.town,
    p.region,
    p.sold
  from public.properties p
  where p.mediaelx_id = _mediaelx_id
     or p.id = (select m.property_id from public.legacy_property_map m where m.mediaelx_id = _mediaelx_id)
  order by (p.mediaelx_id = _mediaelx_id) desc nulls last
  limit 1
$$;

revoke all on function public.legacy_property(bigint) from public;
grant execute on function public.legacy_property(bigint) to anon, authenticated;
