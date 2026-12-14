-- 098: a page of its own for every good place (Bruno, 14 Dec 2026). Hotels, restaurants, things
-- to do, notaries and lawyers get a guide page under their town and kind:
-- /nl-be/regios/costa-blanca-noord/finestrat/hotels/hotel-grand-luxor. Written neutrally (a
-- guide, never "our partner" until the place agrees), from what the place says on its own site
-- plus checked facts (distances, our homes nearby), with questions and answers and a free photo.
-- Live only after the quality check of scripts/pms-import/place-pages.mjs, a few per night.
-- Safe to run more than once.

alter table public.link_prospects
  add column if not exists guide_slug text,          -- "hotel-grand-luxor": last part of the address
  add column if not exists guide_status text not null default 'nieuw'
    check (guide_status in ('nieuw', 'afgekeurd', 'live', 'offline')),
  add column if not exists guide_note text,          -- why it was refused (quality check)
  add column if not exists guide_page jsonb,         -- { "nl-be": { title, intro, body, faq: [{q,a}] }, …, facts: […] }
  add column if not exists guide_written_at timestamptz;

create unique index if not exists link_prospects_guide_slug_key
  on public.link_prospects (lower(page_town), place_type, kind, guide_slug) where guide_slug is not null;
create index if not exists link_prospects_guide_idx on public.link_prospects (guide_status, page_town);

-- Public: one live guide page (by town, kind and address word).
create or replace function public.guide_place(_town text, _type text, _slug text)
returns table (name text, url text, address text, postcode text, phone text,
               lat double precision, lng double precision, page jsonb, partner boolean,
               image_url text, image_credit text, image_page text, written_at timestamptz,
               partner_slug text)
language sql stable security definer set search_path = public as $$
  select p.name, p.url, p.page_address, p.page_postcode, p.page_phone, p.lat, p.lng,
         p.guide_page, p.page_status = 'live',
         p.image_url, p.image_credit, p.image_page, p.guide_written_at,
         case when p.page_status = 'live' then p.page_slug end
  from public.link_prospects p
  where lower(p.page_town) = lower(_town)
    and (p.place_type = _type or (_type in ('notaris', 'advocaat') and p.kind = _type))
    and p.guide_slug = _slug and p.guide_status = 'live' and p.status <> 'afgewezen'
  limit 1
$$;

-- guide_places() also says which places have a guide page (its address word).
drop function if exists public.guide_places(text, text);
create function public.guide_places(_town text, _type text)
returns table (name text, url text, address text, postcode text, phone text,
               lat double precision, lng double precision, slug text, partner boolean,
               image_url text, image_credit text, image_page text, guide_slug text, intro text)
language sql stable security definer set search_path = public as $$
  select p.name, p.url, p.page_address, p.page_postcode, p.page_phone, p.lat, p.lng,
         case when p.page_status = 'live' then p.page_slug end,
         p.page_status = 'live',
         p.image_url, p.image_credit, p.image_page,
         case when p.guide_status = 'live' then p.guide_slug end,
         case when p.guide_status = 'live' then p.guide_page #>> '{nl-be,intro}' end
  from public.link_prospects p
  where lower(p.page_town) = lower(_town)
    and (p.place_type = _type or (_type in ('notaris', 'advocaat') and p.kind = _type))
    and p.status <> 'afgewezen'
  order by (p.guide_status = 'live') desc, (p.image_url is not null) desc, p.name
  limit 60
$$;

revoke all on function public.guide_place(text, text, text) from public;
revoke all on function public.guide_places(text, text) from public;
grant execute on function public.guide_place(text, text, text) to anon, authenticated, service_role;
grant execute on function public.guide_places(text, text) to anon, authenticated, service_role;

-- Public: every live guide page (sitemap, and which town lists may be indexed).
create or replace function public.guide_pages_live()
returns table (town text, rubric text, slug text, locales text[], written_at timestamptz)
language sql stable security definer set search_path = public as $$
  select p.page_town,
         case when p.kind in ('notaris', 'advocaat') then p.kind else p.place_type end,
         p.guide_slug,
         array(select k from jsonb_object_keys(p.guide_page) k where k <> 'facts'),
         p.guide_written_at
  from public.link_prospects p
  where p.guide_status = 'live' and p.guide_slug is not null and p.status <> 'afgewezen'
$$;
revoke all on function public.guide_pages_live() from public;
grant execute on function public.guide_pages_live() to anon, authenticated, service_role;
