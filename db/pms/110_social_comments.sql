-- 110: our own first comment under a social post (Bruno, 1 Jan 2027): a question and, on Facebook
-- and LinkedIn, the link. The social planner writes a draft with every post; PMS → SEO & Content →
-- Social shows it. Placed by the site (src/lib/pms/social-comments.server.ts), only when
-- pms_settings "social_comments" says so: no setting means off. Needs 073. Safe to run twice.

create table if not exists public.social_comments (
  id bigint generated always as identity primary key,
  post_id bigint not null unique references public.social_posts (id) on delete cascade,
  text text not null check (length(text) between 10 and 1000),
  status text not null default 'concept'
    check (status in ('concept', 'goedgekeurd', 'overgeslagen', 'bezig', 'geplaatst', 'mislukt')),
  error text,
  placed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists social_comments_status_idx on public.social_comments (status);

alter table public.social_comments enable row level security;
revoke all on public.social_comments from anon, authenticated;
grant select on public.social_comments to authenticated;
-- Staff change only the text and the decision; placing is done by the server.
grant update (text, status) on public.social_comments to authenticated;
grant all on public.social_comments to service_role;
drop policy if exists "Staff read social comments" on public.social_comments;
create policy "Staff read social comments" on public.social_comments
  for select to authenticated using ((select private.is_staff((select auth.uid()))));
drop policy if exists "Editors decide social comments" on public.social_comments;
create policy "Editors decide social comments" on public.social_comments
  for update to authenticated
  using ((select private.is_editor((select auth.uid())))
    and status in ('concept', 'goedgekeurd', 'overgeslagen'))
  with check ((select private.is_editor((select auth.uid())))
    and status in ('concept', 'goedgekeurd', 'overgeslagen'));

notify pgrst, 'reload schema';

-- Comments of other people under our posts that still need an answer, with the answer Claude
-- drafted. Nothing goes online by itself: someone presses "Plaatsen" in the PMS.
create table if not exists public.social_replies (
  id bigint generated always as identity primary key,
  comment_id text not null unique,        -- HighLevel's id of the comment
  thread_id text not null,                -- the top comment the answer is placed under
  channel text not null check (channel in ('facebook', 'instagram', 'linkedin')),
  voice text not null default 'bedrijf' check (voice in ('bedrijf', 'eigenaar')),
  author text,
  comment text not null,
  commented_at timestamptz not null,
  post_text text,
  post_url text,
  context text,                           -- what was said before in the same thread
  reply text check (length(reply) <= 1000),
  status text not null default 'concept'
    check (status in ('concept', 'overgeslagen', 'bezig', 'geplaatst', 'mislukt')),
  error text,
  placed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists social_replies_status_idx on public.social_replies (status);

alter table public.social_replies enable row level security;
revoke all on public.social_replies from anon, authenticated;
grant select on public.social_replies to authenticated;
grant update (status) on public.social_replies to authenticated;
grant all on public.social_replies to service_role;
drop policy if exists "Staff read social replies" on public.social_replies;
create policy "Staff read social replies" on public.social_replies
  for select to authenticated using ((select private.is_staff((select auth.uid()))));
drop policy if exists "Editors skip social replies" on public.social_replies;
create policy "Editors skip social replies" on public.social_replies
  for update to authenticated
  using ((select private.is_editor((select auth.uid())))
    and status in ('concept', 'overgeslagen'))
  with check ((select private.is_editor((select auth.uid())))
    and status in ('concept', 'overgeslagen'));

notify pgrst, 'reload schema';

-- Answers lead to a WhatsApp chat with our assistant (contact.botWhatsapp in
-- src/data/gold-estates.ts); the filled-in message says which channel someone came from.
insert into public.short_links (code, target_url, title, channel, tags, add_utm)
values
  ('info-linkedin', 'https://wa.me/31854012041?text=Hallo%2C%20ik%20kom%20via%20LinkedIn%20en%20wil%20graag%20meer%20info.',
   'WhatsApp vanuit een reactie op LinkedIn', 'linkedin', array['socialreactie'], false),
  ('info-facebook', 'https://wa.me/31854012041?text=Hallo%2C%20ik%20kom%20via%20Facebook%20en%20wil%20graag%20meer%20info.',
   'WhatsApp vanuit een reactie op Facebook', 'facebook', array['socialreactie'], false)
on conflict (code) do nothing;
-- Bruno approves every comment (1 Jan 2027).
insert into public.pms_settings (key, value)
values ('social_comments', '{"mode": "nakijken"}'::jsonb)
on conflict (key) do nothing;
