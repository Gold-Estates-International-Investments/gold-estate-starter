-- 104: shortlinks on goldestat.es with click tracking (Bruno, 14 Dec 2026).
-- PMS → Shortlinks: goldestat.es/<code> (and, as a fallback, gold-estates.com/s/<code>)
-- redirects to the target and records one click row. Codes are public and easy to guess, so a
-- shortlink never leads to a login link: invitations use goldestat.es/u/<random code>, which
-- goes to gold-estates.com/uitnodiging/<code> (db/pms/103).
-- Managed by admins and by users with the right "shortlinks" (PMS → Gebruikers → Rechten).
-- The website reads and logs with the service role only. Safe to run more than once.

create table if not exists public.short_links (
  id bigint generated always as identity primary key,
  -- Lower case letters, digits and dashes; "u" and "s" are reserved for invitations/fallback.
  code text not null unique
    check (code ~ '^[a-z0-9][a-z0-9-]{0,62}$' and code not in ('u', 's', 'api', 'pms-admin')),
  target_url text not null check (target_url ~ '^https?://[^\s]+$' and length(target_url) <= 2000),
  title text,
  channel text,
  owner_name text,
  tags text[] not null default '{}',
  notes text,
  favorite boolean not null default false,
  -- Add utm_* when the target is on gold-estates.com (defaults: goldestat.es / shortlink /
  -- <code>); the fields below override a default when filled in (UTM builder in the PMS).
  add_utm boolean not null default true,
  utm_source text,
  utm_medium text,
  utm_campaign text,
  utm_content text,
  utm_term text,
  -- After this moment the link goes to expired_url (or the home page).
  expires_at timestamptz,
  expired_url text check (expired_url is null or expired_url ~ '^https?://[^\s]+$'),
  active boolean not null default true,
  source text not null default 'pms' check (source in ('pms', 'rebrandly')),
  click_count int not null default 0,
  -- Clicks counted elsewhere before the move (Rebrandly), shown apart from our own count.
  imported_clicks int not null default 0,
  last_click_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.short_link_clicks (
  id bigint generated always as identity primary key,
  link_id bigint not null references public.short_links (id) on delete cascade,
  clicked_at timestamptz not null default now(),
  country text check (country is null or country ~ '^[A-Z]{2}$'),
  device text check (device is null or device in ('mobile', 'tablet', 'desktop')),
  referrer_host text check (referrer_host is null or length(referrer_host) <= 253),
  language text check (language is null or language ~ '^[a-z]{2}$'),
  -- Opened through the QR code of the link (the QR code carries ?qr=1).
  via_qr boolean not null default false,
  -- From Cloudflare's own location data (never the IP address itself).
  region text check (region is null or length(region) <= 100),
  city text check (city is null or length(city) <= 100),
  os text check (os is null or length(os) <= 40),
  browser text check (browser is null or length(browser) <= 40),
  -- In-app browser or social site the click came from (instagram, facebook, linkedin, …).
  app text check (app is null or length(app) <= 40),
  -- First click of this visitor on this link today, or a repeat: a daily salted hash of
  -- IP + browser, so no visitor can be followed across days and no IP is stored.
  visitor text check (visitor is null or visitor ~ '^[a-f0-9]{16}$'),
  repeat_click boolean not null default false,
  -- Link previews (WhatsApp, Facebook, …) and crawlers: kept, but not counted as a click.
  is_bot boolean not null default false
);

create index if not exists short_link_clicks_link_idx
  on public.short_link_clicks (link_id, clicked_at desc);
create index if not exists short_link_clicks_visitor_idx
  on public.short_link_clicks (link_id, visitor, clicked_at desc);
create index if not exists short_link_clicks_time_idx
  on public.short_link_clicks (clicked_at desc);

-- Keep updated_at and created_by right.
create or replace function public.short_links_stamp()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.code := lower(trim(new.code));
  new.updated_at := now();
  if tg_op = 'INSERT' then
    new.created_by := coalesce(new.created_by, auth.uid());
  end if;
  return new;
end;
$$;
revoke all on function public.short_links_stamp() from public, anon, authenticated;

drop trigger if exists short_links_stamp on public.short_links;
create trigger short_links_stamp
  before insert or update on public.short_links
  for each row execute function public.short_links_stamp();

-- Counter on the link, so the list needs no count over all clicks.
create or replace function public.short_link_clicks_count()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not new.is_bot then
    update public.short_links
      set click_count = click_count + 1, last_click_at = new.clicked_at
      where id = new.link_id;
  end if;
  return new;
end;
$$;
revoke all on function public.short_link_clicks_count() from public, anon, authenticated;

drop trigger if exists short_link_clicks_count on public.short_link_clicks;
create trigger short_link_clicks_count
  after insert on public.short_link_clicks
  for each row execute function public.short_link_clicks_count();

-- Click history from before the move (Rebrandly): clicks per month and the share per country,
-- device, operating system and language, turned into numbers of clicks. Kept per code, so it also
-- fits links added later in the PMS (groep, join).
create table if not exists public.short_link_history (
  code text not null,
  dimension text not null check (dimension in ('month', 'country', 'device', 'os', 'language')),
  key text not null,
  clicks int not null check (clicks >= 0),
  source text not null default 'rebrandly',
  primary key (code, dimension, key)
);
alter table public.short_link_history enable row level security;
revoke all on public.short_link_history from anon;
grant select on public.short_link_history to authenticated;
grant all on public.short_link_history to service_role;
drop policy if exists "Shortlink managers read history" on public.short_link_history;
create policy "Shortlink managers read history" on public.short_link_history
  for select to authenticated
  using ((select private.has_permission((select auth.uid()), 'shortlinks')));

alter table public.short_links enable row level security;
alter table public.short_link_clicks enable row level security;
revoke all on public.short_links from anon;
revoke all on public.short_link_clicks from anon;
grant select, insert, update, delete on public.short_links to authenticated;
grant select on public.short_link_clicks to authenticated;
grant all on public.short_links to service_role;
grant all on public.short_link_clicks to service_role;

drop policy if exists "Shortlink managers" on public.short_links;
create policy "Shortlink managers" on public.short_links
  for all to authenticated
  using ((select private.has_permission((select auth.uid()), 'shortlinks')))
  with check ((select private.has_permission((select auth.uid()), 'shortlinks')));

drop policy if exists "Shortlink managers read clicks" on public.short_link_clicks;
create policy "Shortlink managers read clicks" on public.short_link_clicks
  for select to authenticated
  using ((select private.has_permission((select auth.uid()), 'shortlinks')));

-- Clicks per day for one link or all links (bots left out), for the PMS chart.
create or replace function public.short_link_daily(_days int default 30, _link_id bigint default null)
returns table (day date, link_id bigint, clicks bigint, bots bigint, qr bigint)
language sql
stable
security invoker
set search_path = public
as $$
  select (c.clicked_at at time zone 'Europe/Brussels')::date as day,
         c.link_id,
         count(*) filter (where not c.is_bot) as clicks,
         count(*) filter (where c.is_bot) as bots,
         count(*) filter (where c.via_qr and not c.is_bot) as qr
  from public.short_link_clicks c
  where c.clicked_at >= now() - make_interval(days => greatest(1, least(_days, 400)))
    and (_link_id is null or c.link_id = _link_id)
  group by 1, 2
  order by 1
$$;
revoke all on function public.short_link_daily(int, bigint) from public, anon;
grant execute on function public.short_link_daily(int, bigint) to authenticated, service_role;

-- First link (Bruno, 14 Dec): goldestat.es/pieter → the team page.
insert into public.short_links (code, target_url, title, channel, owner_name, tags)
values ('pieter', 'https://gold-estates.com/team', 'Pieter', 'handtekening', 'Pieter', '{team}')
on conflict (code) do nothing;

-- The goldestat.es links that were in Rebrandly (read 14 Dec 2026), same code and target, so
-- printed and shared links keep working after the DNS change. Their Rebrandly click count is
-- kept in imported_clicks. Left out: two private links (e2fdfe, 190879) and the two WhatsApp
-- group invitations (groep, join): those are added in PMS → Shortlinks, not kept in Git.
insert into public.short_links
  (code, target_url, title, channel, source, imported_clicks, created_at, tags)
values
  ('ge-links', 'https://docs.google.com/spreadsheets/d/1wuxQmuVf2HuzYBD5yWmROANGT595jc9GwSQjCAgjvLA/edit', 'Handige links van Gold Estates (Google Sheet)', 'intern', 'rebrandly', 32, '2025-09-08', '{intern}'),
  ('drive', 'https://drive.google.com/drive/folders/1r2zqHArs7Q2yzk3uKXyrJWZsptN5tdcF', 'Google Drive-map', 'intern', 'rebrandly', 33, '2025-09-08', '{intern}'),
  ('reviews', 'https://search.google.com/local/writereview?placeid=ChIJGTw8FuuXw0cRz_ribio5b1M', 'Google-review schrijven', 'reviews', 'rebrandly', 7, '2025-09-08', '{klanten}'),
  ('social-media-styler', 'https://chatgpt.com/g/g-68beee3b5ab081918768d5a405d982aa-social-media-outreach-styler', 'ChatGPT Social Media Outreach Styler', 'intern', 'rebrandly', 42, '2025-09-08', '{intern}'),
  ('onboarding', 'https://go.shrtt.link/widget/form/FfyCPTS13n6nzqBGVsXW', 'Onboarding-formulier', 'intern', 'rebrandly', 11, '2025-08-22', '{intern}'),
  ('daily-tasks', 'https://docs.google.com/forms/d/e/1FAIpQLSfWRtW1kKy66jPgFiknqbdtRk2TKW-AQhGWomewZOup2o9mww/viewform', 'Daily Task-formulier', 'intern', 'rebrandly', 221, '2025-08-21', '{intern}'),
  ('belot', 'https://script.google.com/macros/s/AKfycbxdj4MGBBZpFYve2-RRvrdaQWPwusqwo2FZScZYfieCd-rNgtFMIDgoeAC0gXDcqCWu3w/exec', 'Belot (Google Script)', 'intern', 'rebrandly', 4, '2025-01-12', '{intern}')
on conflict (code) do nothing;

-- Rebrandly history of the goldestat.es links (read through the Rebrandly API on 14 Dec 2026).
insert into public.short_link_history (code, dimension, key, clicks)
values
  ('groep', 'month', '2025-10', 1),
  ('groep', 'country', 'BE', 1),
  ('groep', 'device', 'mobile', 1),
  ('groep', 'os', 'ios', 1),
  ('groep', 'language', 'en', 1),
  ('join', 'month', '2025-09', 1),
  ('join', 'month', '2025-10', 4),
  ('join', 'month', '2025-12', 1),
  ('join', 'month', '2026-02', 1),
  ('join', 'month', '2026-11', 4),
  ('join', 'country', 'BE', 1),
  ('join', 'country', 'BG', 4),
  ('join', 'country', 'EG', 1),
  ('join', 'country', 'ES', 4),
  ('join', 'country', 'GB', 1),
  ('join', 'device', 'desktop', 5),
  ('join', 'device', 'mobile', 6),
  ('join', 'os', 'android', 1),
  ('join', 'os', 'ios', 5),
  ('join', 'os', 'macos', 1),
  ('join', 'os', 'windows', 4),
  ('join', 'language', 'en', 5),
  ('join', 'language', 'nl', 1),
  ('join', 'language', 'pl', 1),
  ('join', 'language', 'ru', 4),
  ('ge-links', 'month', '2025-10', 4),
  ('ge-links', 'month', '2025-11', 2),
  ('ge-links', 'month', '2025-12', 2),
  ('ge-links', 'month', '2026-01', 2),
  ('ge-links', 'month', '2026-02', 1),
  ('ge-links', 'month', '2026-03', 2),
  ('ge-links', 'month', '2026-04', 9),
  ('ge-links', 'month', '2026-05', 6),
  ('ge-links', 'month', '2026-06', 2),
  ('ge-links', 'month', '2026-08', 1),
  ('ge-links', 'month', '2026-10', 1),
  ('ge-links', 'country', 'BE', 4),
  ('ge-links', 'country', 'ES', 12),
  ('ge-links', 'country', 'NL', 16),
  ('ge-links', 'device', 'desktop', 32),
  ('ge-links', 'os', 'macos', 20),
  ('ge-links', 'os', 'windows', 12),
  ('ge-links', 'language', 'en', 6),
  ('ge-links', 'language', 'nl', 26),
  ('drive', 'month', '2025-09', 2),
  ('drive', 'month', '2025-10', 2),
  ('drive', 'month', '2025-11', 10),
  ('drive', 'month', '2025-12', 2),
  ('drive', 'month', '2026-01', 4),
  ('drive', 'month', '2026-02', 1),
  ('drive', 'month', '2026-04', 6),
  ('drive', 'month', '2026-05', 4),
  ('drive', 'month', '2026-09', 1),
  ('drive', 'month', '2026-10', 1),
  ('drive', 'country', 'BE', 3),
  ('drive', 'country', 'ES', 7),
  ('drive', 'country', 'ID', 1),
  ('drive', 'country', 'NL', 22),
  ('drive', 'device', 'desktop', 32),
  ('drive', 'device', 'mobile', 1),
  ('drive', 'os', 'android', 1),
  ('drive', 'os', 'macos', 28),
  ('drive', 'os', 'windows', 4),
  ('drive', 'language', 'en', 2),
  ('drive', 'language', 'nl', 31),
  ('reviews', 'month', '2025-09', 2),
  ('reviews', 'month', '2025-11', 2),
  ('reviews', 'month', '2026-02', 2),
  ('reviews', 'month', '2026-04', 1),
  ('reviews', 'country', 'BE', 3),
  ('reviews', 'country', 'NL', 4),
  ('reviews', 'device', 'desktop', 7),
  ('reviews', 'os', 'macos', 7),
  ('reviews', 'language', 'en', 1),
  ('reviews', 'language', 'nl', 6),
  ('social-media-styler', 'month', '2025-09', 1),
  ('social-media-styler', 'month', '2025-10', 5),
  ('social-media-styler', 'month', '2025-11', 2),
  ('social-media-styler', 'month', '2025-12', 2),
  ('social-media-styler', 'month', '2026-01', 1),
  ('social-media-styler', 'month', '2026-02', 12),
  ('social-media-styler', 'month', '2026-03', 3),
  ('social-media-styler', 'month', '2026-04', 4),
  ('social-media-styler', 'month', '2026-05', 10),
  ('social-media-styler', 'month', '2026-06', 2),
  ('social-media-styler', 'country', 'BE', 3),
  ('social-media-styler', 'country', 'ES', 13),
  ('social-media-styler', 'country', 'NL', 26),
  ('social-media-styler', 'device', 'desktop', 42),
  ('social-media-styler', 'os', 'macos', 25),
  ('social-media-styler', 'os', 'windows', 17),
  ('social-media-styler', 'language', 'en', 6),
  ('social-media-styler', 'language', 'nl', 36),
  ('onboarding', 'month', '2025-08', 2),
  ('onboarding', 'month', '2025-09', 1),
  ('onboarding', 'month', '2025-12', 1),
  ('onboarding', 'month', '2026-04', 1),
  ('onboarding', 'month', '2026-06', 3),
  ('onboarding', 'month', '2026-12', 3),
  ('onboarding', 'country', 'BE', 3),
  ('onboarding', 'country', 'ES', 2),
  ('onboarding', 'country', 'NL', 3),
  ('onboarding', 'country', 'PL', 3),
  ('onboarding', 'device', 'desktop', 11),
  ('onboarding', 'os', 'macos', 5),
  ('onboarding', 'os', 'windows', 6),
  ('onboarding', 'language', 'nl', 8),
  ('onboarding', 'language', 'others', 3),
  ('daily-tasks', 'month', '2025-08', 76),
  ('daily-tasks', 'month', '2025-09', 70),
  ('daily-tasks', 'month', '2025-11', 20),
  ('daily-tasks', 'month', '2025-12', 4),
  ('daily-tasks', 'month', '2026-01', 7),
  ('daily-tasks', 'month', '2026-02', 8),
  ('daily-tasks', 'month', '2026-03', 4),
  ('daily-tasks', 'month', '2026-04', 20),
  ('daily-tasks', 'month', '2026-05', 4),
  ('daily-tasks', 'month', '2026-06', 5),
  ('daily-tasks', 'month', '2026-08', 2),
  ('daily-tasks', 'month', '2026-11', 1),
  ('daily-tasks', 'country', 'BE', 73),
  ('daily-tasks', 'country', 'ES', 36),
  ('daily-tasks', 'country', 'NL', 112),
  ('daily-tasks', 'device', 'desktop', 126),
  ('daily-tasks', 'device', 'mobile', 95),
  ('daily-tasks', 'os', 'android', 7),
  ('daily-tasks', 'os', 'ios', 88),
  ('daily-tasks', 'os', 'macos', 72),
  ('daily-tasks', 'os', 'windows', 54),
  ('daily-tasks', 'language', 'en', 19),
  ('daily-tasks', 'language', 'nl', 202),
  ('belot', 'month', '2025-01', 4),
  ('belot', 'country', 'BE', 4),
  ('belot', 'device', 'desktop', 1),
  ('belot', 'device', 'mobile', 3),
  ('belot', 'os', 'ios', 3),
  ('belot', 'os', 'macos', 1),
  ('belot', 'language', 'nl', 4)
on conflict (code, dimension, key) do update set clicks = excluded.clicks;
