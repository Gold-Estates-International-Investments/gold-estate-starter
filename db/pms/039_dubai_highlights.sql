-- 039: Selling points of Dubai projects (after 037).
--
-- properties.highlights: payment plan split (e.g. "60/40", DLD fee excluded), post-handover
-- share, DLD waiver, pre-sale/launch/ready, expected handover and construction progress, as
-- given by Alnair. The website shows them as labels on the photo and as a payment plan on
-- the project page. Safe to run more than once.

alter table public.properties
  add column if not exists highlights jsonb not null default '{}'::jsonb;

-- Selling points of the homes on a page of results (only homes that are online).
create or replace function public.property_highlights(_ids bigint[])
returns table (id bigint, highlights jsonb)
language sql
stable
security definer
set search_path = public
as $$
  select p.id, p.highlights
  from public.properties p
  where p.id = any (_ids) and p.published and p.archived_at is null
    and p.highlights <> '{}'::jsonb
$$;

revoke all on function public.property_highlights(bigint[]) from public;
grant execute on function public.property_highlights(bigint[]) to anon, authenticated;
