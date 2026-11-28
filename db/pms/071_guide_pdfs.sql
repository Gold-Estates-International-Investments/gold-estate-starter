-- 071: downloadable PDF versions of the guides (the "library" on /nl/gidsen). Per guide and
-- language one PDF in the private storage bucket "guide-pdfs" (made at night by the GitHub
-- Action "Guide PDFs", with an extra checklist and cost overview). Visitors get a link only
-- after the download form (a temporary signed link, also sent by e-mail). guide_pdfs tells the
-- site which PDFs exist. Safe to run more than once.

insert into storage.buckets (id, name, public)
values ('guide-pdfs', 'guide-pdfs', false)
on conflict (id) do nothing;

create table if not exists public.guide_pdfs (
  post_id bigint not null references public.blog_posts (id) on delete cascade,
  locale text not null,
  path text not null,
  bytes int,
  pages int,
  made_at timestamptz not null default now(),
  primary key (post_id, locale)
);

alter table public.guide_pdfs enable row level security;
grant select on public.guide_pdfs to anon, authenticated;
grant all on public.guide_pdfs to service_role;
drop policy if exists "Everyone sees which guide PDFs exist" on public.guide_pdfs;
create policy "Everyone sees which guide PDFs exist" on public.guide_pdfs for select using (true);

notify pgrst, 'reload schema';
