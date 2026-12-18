-- Shortlinks (db/pms/104): the last Rebrandly click per goldestat.es link, and removal of the
-- test clicks made on 18 Dec 2026 while goldestat.es was switched from Rebrandly to this site.
-- Idempotent: safe to run again.
--
-- Rebrandly totals were checked again on 18 Dec 2026 and equal the imported numbers in
-- short_links.imported_clicks and short_link_history (no Rebrandly clicks after the import).

-- 1. Test clicks by Claude (curl and one browser visit) on 18 Dec 2026, 13:10-13:25 Brussels
--    time, right after the DNS switch.
delete from public.short_link_clicks
where clicked_at >= '2026-12-18 12:10:00+00'
  and clicked_at < '2026-12-18 12:25:00+00';

-- 2. Own counters again from the click rows that remain (bots never count).
update public.short_links s
set click_count = coalesce(c.n, 0),
    last_click_at = c.last_at
from public.short_links l
left join (
  select link_id, count(*) as n, max(clicked_at) as last_at
  from public.short_link_clicks
  where not is_bot
  group by link_id
) c on c.link_id = l.id
where s.id = l.id;

-- 3. Last click in Rebrandly (lastClickAt from the Rebrandly API, 18 Dec 2026), unless the
--    link has a newer click of its own.
update public.short_links s
set last_click_at = greatest(coalesce(s.last_click_at, v.ts), v.ts)
from (
  values
    ('groep', timestamptz '2025-10-11 13:46:50+00'),
    ('join', timestamptz '2026-11-09 03:51:39+00'),
    ('ge-links', timestamptz '2026-10-16 22:27:23+00'),
    ('drive', timestamptz '2026-10-16 22:28:05+00'),
    ('reviews', timestamptz '2026-04-03 13:35:06+00'),
    ('social-media-styler', timestamptz '2026-06-29 10:59:12+00'),
    ('onboarding', timestamptz '2026-12-07 16:31:46+00'),
    ('daily-tasks', timestamptz '2026-11-24 21:33:48+00'),
    ('belot', timestamptz '2025-01-12 11:14:20+00')
) as v(code, ts)
where s.code = v.code;
