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
