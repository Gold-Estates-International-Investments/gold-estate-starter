-- 079: what every blog article is about, for its lead blocks (src/lib/blog-cta.server.ts): the
-- country, the places (towns) and regions it names, and the kind of article (regio, kopen,
-- investeren, levensstijl). Filled by Claude for all articles at once (scripts/pms-import/
-- blog-targets.mjs), editable in PMS → Blog (edited = kept by later runs).
-- The article page shows: a property alert for these places halfway and at the end, 3 to 6
-- homes from them, and a call to action that fits the kind.
-- Safe to run more than once.

create table if not exists public.blog_targets (
  post_id bigint primary key references public.blog_posts (id) on delete cascade,
  country text not null default 'es' check (country in ('es', 'ae', 'both')),
  places text[] not null default '{}',
  regions text[] not null default '{}',
  kind text not null default 'levensstijl'
    check (kind in ('regio', 'kopen', 'investeren', 'levensstijl')),
  edited boolean not null default false,
  updated_at timestamptz not null default now()
);

alter table public.blog_targets enable row level security;
grant select on public.blog_targets to anon, authenticated;
grant all on public.blog_targets to service_role;
grant insert, update, delete on public.blog_targets to authenticated;
drop policy if exists "Read blog targets" on public.blog_targets;
create policy "Read blog targets" on public.blog_targets for select using (true);
drop policy if exists "Editors manage blog targets" on public.blog_targets;
create policy "Editors manage blog targets" on public.blog_targets
  for all to authenticated
  using ((select private.is_editor((select auth.uid()))))
  with check ((select private.is_editor((select auth.uid()))));

notify pgrst, 'reload schema';
