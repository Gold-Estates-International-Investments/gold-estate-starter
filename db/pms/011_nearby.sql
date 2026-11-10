-- 011: "In de buurt" as structured data (block with icons), and photo order kept by hand.
-- Claude fills it together with the description: a list of real, well-known places near the
-- home with their kind, name and an honest travel time or distance. The website and the PMS
-- render it with icons; the description itself keeps only a short paragraph about the area.
--
-- nearby = [{ "kind": "airport", "name": "Alicante-Elche Airport", "minutes": 25,
--             "km": null, "mode": "drive" }, ...]
-- kind:  airport | beach | golf | marina | school | shopping | market | hospital |
--        theme_park | sight | nature | town | train
-- mode:  drive | walk  (minutes = travel time; km = distance; one of both may be null)

alter table public.properties
  add column if not exists nearby jsonb not null default '[]'::jsonb;

comment on column public.properties.nearby is
  'Places near the home (kind, name, minutes, km, mode), written by the AI rewrite; see db/pms/011_nearby.sql.';

-- Photos arranged by hand in the PMS (main photo, order, removed feed photos) survive the
-- nightly feed import: the import then keeps the order, adds new feed photos at the end and
-- only drops photos that left the feed. Feed photos removed in the PMS are hidden, not
-- deleted, so the feed cannot bring them back.
alter table public.properties
  add column if not exists images_custom boolean not null default false;

alter table public.property_images
  add column if not exists hidden boolean not null default false;

-- When a home was marked as sold (set by the PMS), for "recently sold" on the website and for
-- the rule that sold feed homes stay visible for a while before they redirect.
alter table public.properties
  add column if not exists sold_at timestamptz;
update public.properties set sold_at = coalesce(sold_at, updated_at) where sold and sold_at is null;
