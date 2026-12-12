-- 094: partner pages in more languages.
-- page_translations  { "en": { "title": "...", "intro": "...", "body": "..." }, "es": { ... } }
-- The page's own language stays page_locale with page_title/intro/body; a translation opens the
-- same page at /partners/<slug> (English), /es/partners/<slug>, … with the same preview token.
alter table public.link_prospects
  add column if not exists page_translations jsonb not null default '{}'::jsonb;
alter table public.link_prospects drop constraint if exists link_prospects_page_translations_check;
alter table public.link_prospects add constraint link_prospects_page_translations_check
  check (jsonb_typeof(page_translations) = 'object');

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
    'translations', p.page_translations,
    'updated', p.updated_at)
  from public.link_prospects p
  where p.page_slug = _slug
    and (p.page_status = 'live' or (p.page_status = 'concept' and _token is not null and p.page_token = _token))
  limit 1
$$;
revoke all on function public.partner_page(text, uuid) from public;
grant execute on function public.partner_page(text, uuid) to anon, authenticated, service_role;
