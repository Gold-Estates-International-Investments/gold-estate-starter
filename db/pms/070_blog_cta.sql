-- 070: a call to action that fits each blog article. Per article and language: the question
-- the adviser asks ("Wil je weten wat jouw aankoop in Spanje in totaal kost?"), the text the
-- form starts with, the country (es / ae / both) and the place the article is about (for three
-- matching homes under the article). Written by Claude in the night (GitHub Action, mode
-- "blogcta"); editable in the PMS. Without a row the site uses a general question per country.
-- Safe to run more than once.

create table if not exists public.blog_cta (
  post_id bigint not null references public.blog_posts (id) on delete cascade,
  locale text not null,
  question text not null,
  prefill text,
  country text not null default 'both' check (country in ('es', 'ae', 'both')),
  place text,
  origin text not null default 'ai' check (origin in ('ai', 'manual')),
  updated_at timestamptz not null default now(),
  primary key (post_id, locale)
);

alter table public.blog_cta enable row level security;
grant select on public.blog_cta to anon, authenticated;
grant insert, update, delete on public.blog_cta to authenticated;
grant all on public.blog_cta to service_role;

drop policy if exists "Everyone reads blog CTAs" on public.blog_cta;
create policy "Everyone reads blog CTAs" on public.blog_cta for select using (true);
drop policy if exists "Editors write blog CTAs" on public.blog_cta;
create policy "Editors write blog CTAs" on public.blog_cta
  for all to authenticated
  using ((select private.is_editor((select auth.uid()))))
  with check ((select private.is_editor((select auth.uid()))));

notify pgrst, 'reload schema';
