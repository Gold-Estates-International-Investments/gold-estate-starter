-- 097: photos on the guide pages (Bruno, 14 Dec 2026). "A photo says more than a thousand words":
-- places get a free photo from Wikimedia Commons when OpenStreetMap links one (tags image,
-- wikimedia_commons or wikidata), always with the maker, the licence and a link to the file,
-- as the licence asks. Without such a photo the page shows a neutral tile, never someone
-- else's photo from their own site.
-- Safe to run more than once.

alter table public.link_prospects
  add column if not exists image_url text,       -- Wikimedia Commons thumbnail (960 px)
  add column if not exists image_credit text,    -- "Maker, CC BY-SA 4.0"
  add column if not exists image_page text;      -- the file page on commons.wikimedia.org

-- guide_places() gets the photo: a new return type, so drop and create again.
drop function if exists public.guide_places(text, text);
create function public.guide_places(_town text, _type text)
returns table (name text, url text, address text, postcode text, phone text,
               lat double precision, lng double precision, slug text, partner boolean,
               image_url text, image_credit text, image_page text)
language sql stable security definer set search_path = public as $$
  select p.name, p.url, p.page_address, p.page_postcode, p.page_phone, p.lat, p.lng,
         case when p.page_status = 'live' then p.page_slug end,
         p.page_status = 'live',
         p.image_url, p.image_credit, p.image_page
  from public.link_prospects p
  where lower(p.page_town) = lower(_town)
    and (p.place_type = _type or (_type in ('notaris', 'advocaat') and p.kind = _type))
    and p.status <> 'afgewezen'
  order by (p.page_status = 'live') desc, (p.image_url is not null) desc, p.name
  limit 60
$$;

revoke all on function public.guide_places(text, text) from public;
grant execute on function public.guide_places(text, text) to anon, authenticated, service_role;
