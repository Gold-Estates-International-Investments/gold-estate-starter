-- 031: Company documents (licences, certificates, contracts) in the PMS, for admins only.
--
-- Private storage bucket "company-documents" (never public: files are opened with a link
-- that works for one minute) and a table with title, category and expiry date, so the PMS
-- can warn before a licence expires. Only PMS admins can see, add or remove documents.
-- Safe to run more than once.

create table if not exists public.company_documents (
  id bigint generated always as identity primary key,
  title text not null,
  category text not null default 'licence'
    check (category in ('licence', 'certificate', 'contract', 'insurance', 'other')),
  file_path text not null unique,
  file_name text not null,
  expires_on date,
  notes text,
  uploaded_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);

alter table public.company_documents enable row level security;
revoke all on public.company_documents from anon;
grant select, insert, update, delete on public.company_documents to authenticated;

drop policy if exists "Admins manage company documents" on public.company_documents;
create policy "Admins manage company documents" on public.company_documents
  for all to authenticated
  using ((select private.has_role((select auth.uid()), 'admin')))
  with check ((select private.has_role((select auth.uid()), 'admin')));

insert into storage.buckets (id, name, public, file_size_limit)
values ('company-documents', 'company-documents', false, 26214400)
on conflict (id) do update set public = false;

drop policy if exists "Admins read company documents" on storage.objects;
create policy "Admins read company documents" on storage.objects
  for select to authenticated
  using (bucket_id = 'company-documents' and (select private.has_role((select auth.uid()), 'admin')));
drop policy if exists "Admins upload company documents" on storage.objects;
create policy "Admins upload company documents" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'company-documents' and (select private.has_role((select auth.uid()), 'admin')));
drop policy if exists "Admins delete company documents" on storage.objects;
create policy "Admins delete company documents" on storage.objects
  for delete to authenticated
  using (bucket_id = 'company-documents' and (select private.has_role((select auth.uid()), 'admin')));
