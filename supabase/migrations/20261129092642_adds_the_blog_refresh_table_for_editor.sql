-- 072: blog articles brought up to date (and guides expanded, with their questions and answers). A night job (GitHub "Blog refresh") lets Claude check
-- the facts of an existing article against current official sources and rewrite it for today,
-- in every language the article has. The new version waits in blog_refresh ("te_keuren") until
-- an editor approves it in PMS → Blog; approve_blog_refresh() then puts it online and sets
-- blog_posts.refreshed_at, which the site shows as the article's date ("Bijgewerkt").
-- Safe to run more than once.

alter table public.blog_posts add column if not exists refreshed_at timestamptz;

create table if not exists public.blog_refresh (
  post_id bigint not null references public.blog_posts (id) on delete cascade,
  locale text not null,
  title text not null,
  excerpt text,
  html text not null,
  summary text,
  -- Guides: the new questions and answers (null for blog articles: they keep theirs).
  faq jsonb,
  sources jsonb not null default '[]'::jsonb,
  status text not null default 'te_keuren' check (status in ('te_keuren', 'goedgekeurd', 'afgewezen')),
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by uuid,
  primary key (post_id, locale)
);
alter table public.blog_refresh add column if not exists faq jsonb;

alter table public.blog_refresh enable row level security;
revoke all on public.blog_refresh from anon;
grant select, update on public.blog_refresh to authenticated;
grant all on public.blog_refresh to service_role;
drop policy if exists "Staff read blog refresh" on public.blog_refresh;
create policy "Staff read blog refresh" on public.blog_refresh
  for select to authenticated using ((select private.is_staff((select auth.uid()))));
drop policy if exists "Editors decide blog refresh" on public.blog_refresh;
create policy "Editors decide blog refresh" on public.blog_refresh
  for update to authenticated
  using ((select private.is_editor((select auth.uid()))))
  with check ((select private.is_editor((select auth.uid()))));

-- Approve: the new texts replace the article's texts (same address), and the article gets
-- today's date as "updated".
create or replace function public.approve_blog_refresh(_post_id bigint)
returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not private.is_editor(auth.uid()) then
    raise exception 'not allowed';
  end if;
  update public.blog_post_translations t
     set title = r.title, excerpt = coalesce(r.excerpt, t.excerpt), html = r.html,
         faq = coalesce(r.faq, t.faq), updated_at = now()
     from public.blog_refresh r
    where r.post_id = _post_id and r.status = 'te_keuren'
      and t.post_id = r.post_id and t.locale = r.locale;
  get diagnostics n = row_count;
  update public.blog_refresh
     set status = 'goedgekeurd', decided_at = now(), decided_by = auth.uid()
   where post_id = _post_id and status = 'te_keuren';
  if n > 0 then
    update public.blog_posts set refreshed_at = now() where id = _post_id;
  end if;
  return n;
end $$;

revoke all on function public.approve_blog_refresh(bigint) from public, anon;
grant execute on function public.approve_blog_refresh(bigint) to authenticated;

notify pgrst, 'reload schema';