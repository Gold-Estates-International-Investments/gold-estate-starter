-- 041: Resale homes from the feeds come into the PMS, but are not shown on the website,
-- unless switched on per feed (PMS → Feeds → "Herverkoop tonen op de website").
--
-- * feeds.show_resale (default off).
-- * A resale home of such a feed is taken offline (published = false) when it is imported,
--   or when its condition changes to resale. It is simply not shown: no "no longer
--   available" page, it stays out of lists, search and sitemaps. Its old address leads to
--   similar homes.
-- * Switching show_resale on or off puts all resale homes of that feed online or offline.
-- * A home can still be put online by hand in the PMS; the nightly import does not undo that.
-- * Own homes (Mediaelx / entered in the PMS) are never touched.
-- Safe to run more than once.

alter table public.feeds
  add column if not exists show_resale boolean not null default false;

-- New or changed resale homes of a feed without "show resale": offline.
create or replace function private.resale_visibility()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.source = 'feed' and new.condition = 'resale' and new.feed_id is not null
     and not coalesce((select f.show_resale from public.feeds f where f.id = new.feed_id), true) then
    new.published := false;
  end if;
  return new;
end
$$;

drop trigger if exists properties_resale_visibility on public.properties;
create trigger properties_resale_visibility
  before insert or update of condition, feed_id on public.properties
  for each row execute function private.resale_visibility();

-- Switching a feed's "show resale" puts its resale homes online or offline.
create or replace function private.feed_resale_switched()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.show_resale is distinct from old.show_resale then
    update public.properties
    set published = new.show_resale
    where feed_id = new.id and source = 'feed' and condition = 'resale';
  end if;
  return new;
end
$$;

drop trigger if exists feeds_resale_switched on public.feeds;
create trigger feeds_resale_switched
  after update of show_resale on public.feeds
  for each row execute function private.feed_resale_switched();

-- Now: resale homes of feeds without "show resale" go offline.
update public.properties p
set published = false
from public.feeds f
where p.feed_id = f.id
  and p.source = 'feed'
  and p.condition = 'resale'
  and p.published
  and not f.show_resale;
