-- 074: the social planner learns from its results. Every post gets its own campaign code in its
-- link (utm_campaign "sp-…"). The site counts the visits by people through that link
-- (social_clicks; bots that fetch link previews are not counted) and the leads with that
-- campaign tag. social_stats() gives per post the visits and leads; the planner uses it to pick
-- the days and hours that bring the most, per channel and kind of post.
-- Also: posts in two voices. "bedrijf" goes to the Gold Estates pages; "eigenaar" is the
-- founder's own version (his own text, in his own voice, about the same item) on his personal
-- accounts. Which account is which, the site works out itself (PMS → SEO & Content → Social).
-- Safe to run more than once.

alter table public.social_posts add column if not exists voice text not null default 'bedrijf';
alter table public.social_posts drop constraint if exists social_posts_voice_check;
alter table public.social_posts add constraint social_posts_voice_check
  check (voice in ('bedrijf', 'eigenaar'));
-- The same item once per channel and voice (was: once per channel).
alter table public.social_posts drop constraint if exists social_posts_channel_kind_ref_key;
create unique index if not exists social_posts_item_key
  on public.social_posts (channel, voice, kind, ref);

alter table public.social_posts add column if not exists campaign text;
create unique index if not exists social_posts_campaign_key
  on public.social_posts (campaign) where campaign is not null;

create table if not exists public.social_clicks (
  campaign text primary key,
  clicks int not null default 0,
  first_at timestamptz not null default now(),
  last_at timestamptz not null default now()
);
alter table public.social_clicks enable row level security;
revoke all on public.social_clicks from anon, authenticated;
grant select on public.social_clicks to authenticated;
grant all on public.social_clicks to service_role;
drop policy if exists "Staff read social clicks" on public.social_clicks;
create policy "Staff read social clicks" on public.social_clicks
  for select to authenticated using ((select private.is_staff((select auth.uid()))));

-- Adds counted visits per campaign (called by the site's server with the service role).
create or replace function public.social_click_add(_rows jsonb)
returns void
language sql security definer set search_path = public as $$
  insert into public.social_clicks as c (campaign, clicks)
  select left(r->>'campaign', 80), sum((r->>'clicks')::int)
  from jsonb_array_elements(_rows) r
  where r->>'campaign' like 'sp-%'
  group by 1
  on conflict (campaign) do update
    set clicks = c.clicks + excluded.clicks, last_at = now();
$$;
revoke all on function public.social_click_add(jsonb) from public, anon, authenticated;
grant execute on function public.social_click_add(jsonb) to service_role;

-- Per post of the last _days: visits through its link and leads with its campaign tag.
drop function if exists public.social_stats(int);
create function public.social_stats(_days int default 90)
returns table (
  id bigint, channel text, voice text, kind text, title text, scheduled_at timestamptz,
  campaign text, clicks int, leads int
)
language sql stable security definer set search_path = public as $$
  select p.id, p.channel, p.voice, p.kind, p.title, p.scheduled_at, p.campaign,
         coalesce(c.clicks, 0),
         (select count(*)::int from public.leads l
           where p.campaign is not null and l.tags @> array['utm-campaign-' || p.campaign])
  from public.social_posts p
  left join public.social_clicks c on c.campaign = p.campaign
  where p.status = 'verstuurd'
    and p.scheduled_at >= now() - make_interval(days => least(greatest(_days, 1), 730))
    and (auth.role() = 'service_role' or private.is_staff(auth.uid()))
  order by p.scheduled_at desc
$$;
revoke all on function public.social_stats(int) from public, anon;
grant execute on function public.social_stats(int) to authenticated, service_role;

notify pgrst, 'reload schema';
