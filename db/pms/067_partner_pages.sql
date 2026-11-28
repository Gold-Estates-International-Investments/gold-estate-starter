-- 067: partner pages for PMS → SEO & Content → Links. Each site in link_prospects can get a
-- page on gold-estates.com that presents the partner (/nl/partners/<slug>, /partners/<slug>, …).
-- While the page is a concept ("concept") only someone with its secret preview link can open it
-- (and search engines may not index it): that link goes in the proposal mail ("this is how we
-- would present you"). Once the partner agrees, the page goes "live" and is listed on /partners.
-- their_text: the ready-made text about Gold Estates we offer for the partner's own site.
-- Safe to run more than once.

alter table public.link_prospects
  add column if not exists page_slug text,
  add column if not exists page_locale text,
  add column if not exists page_status text not null default 'geen',
  add column if not exists page_token uuid not null default gen_random_uuid(),
  add column if not exists page_title text,
  add column if not exists page_intro text,
  add column if not exists page_body text,
  add column if not exists page_logo_url text,
  add column if not exists their_text text,
  add column if not exists youtube boolean not null default false;

do $$ begin
  alter table public.link_prospects add constraint link_prospects_page_status_check
    check (page_status in ('geen', 'concept', 'live'));
exception when duplicate_object then null; end $$;

do $$ begin
  alter table public.link_prospects add constraint link_prospects_page_slug_check
    check (page_slug is null or page_slug ~ '^[a-z0-9-]{2,80}$');
exception when duplicate_object then null; end $$;

create unique index if not exists link_prospects_page_slug_key
  on public.link_prospects (page_slug) where page_slug is not null;

-- One partner page: live ones for everybody, a concept only with its preview token.
create or replace function public.partner_page(_slug text, _token uuid default null)
returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'slug', p.page_slug, 'locale', coalesce(p.page_locale, 'nl'), 'status', p.page_status,
    'name', p.name, 'url', p.url, 'kind', p.kind, 'market', p.market,
    'title', coalesce(nullif(p.page_title, ''), p.name),
    'intro', p.page_intro, 'body', p.page_body, 'logo', p.page_logo_url,
    'updated', p.updated_at)
  from public.link_prospects p
  where p.page_slug = _slug
    and (p.page_status = 'live' or (p.page_status = 'concept' and _token is not null and p.page_token = _token))
  limit 1
$$;

-- All live partner pages (the /partners overview and the sitemap).
create or replace function public.partner_pages()
returns table (slug text, locale text, name text, kind text, market text, title text, intro text, logo text, updated timestamptz)
language sql stable security definer set search_path = public as $$
  select p.page_slug, coalesce(p.page_locale, 'nl'), p.name, p.kind, p.market,
         coalesce(nullif(p.page_title, ''), p.name), p.page_intro, p.page_logo_url, p.updated_at
  from public.link_prospects p
  where p.page_status = 'live' and p.page_slug is not null
  order by p.name
$$;

revoke all on function public.partner_page(text, uuid) from public;
revoke all on function public.partner_pages() from public;
grant execute on function public.partner_page(text, uuid) to anon, authenticated, service_role;
grant execute on function public.partner_pages() to anon, authenticated, service_role;

notify pgrst, 'reload schema';
