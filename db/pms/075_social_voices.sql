-- 075: social posts in two voices. "bedrijf" goes to the Gold Estates pages; "eigenaar" is the
-- founder's own version (his own text, in his own voice, about the same item) on his personal
-- accounts. Which account is which, the site works out itself (PMS → SEO & Content → Social,
-- src/lib/pms/social.server.ts). The same item once per channel and voice. social_stats() now
-- also gives the voice, so the planner learns the best times per voice.
-- Safe to run more than once.

alter table public.social_posts add column if not exists voice text not null default 'bedrijf';
alter table public.social_posts drop constraint if exists social_posts_voice_check;
alter table public.social_posts add constraint social_posts_voice_check
  check (voice in ('bedrijf', 'eigenaar'));
alter table public.social_posts drop constraint if exists social_posts_channel_kind_ref_key;
create unique index if not exists social_posts_item_key
  on public.social_posts (channel, voice, kind, ref);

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
