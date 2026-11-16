-- 043: Guides (Gidsen / Guides / Guías …), managed in PMS → Blog.
--
-- A guide is a blog post of kind "guide": same editor, photos, languages and status as an
-- article, plus questions and answers (blog_post_translations.faq, already there since 017:
-- a list of {"q": "...", "a": "..."} per language). On the website guides have their own
-- overview and pages (/nl/gidsen, /guides, /fr/guides, …); the questions also go to search
-- engines and AI assistants as FAQ data. New guides: PMS → Blog → new → kind "Gids".
-- sort_order: order on the guides overview (low first).
-- Safe to run more than once.

alter table public.blog_posts
  add column if not exists kind text not null default 'article',
  add column if not exists sort_order int not null default 0;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'blog_posts_kind_check') then
    alter table public.blog_posts
      add constraint blog_posts_kind_check check (kind in ('article', 'guide'));
  end if;
end
$$;

create index if not exists blog_posts_kind_idx on public.blog_posts (kind, sort_order)
  where status = 'published';
