-- 059: YouTube texts per home (PMS → pand → block "YouTube"): title, opening sentences, tags
-- and hashtags per language, written once by Claude (button "Opnieuw schrijven"). Figures,
-- link, contact and playlist are added by the PMS itself from the home's data, never by Claude.
-- Safe to run more than once.

create table if not exists public.property_youtube (
  property_id bigint not null references public.properties (id) on delete cascade,
  locale text not null check (locale in ('nl', 'fr', 'en', 'de', 'es', 'pl')),
  title text not null,
  intro text not null,
  tags text[] not null default '{}',
  hashtags text[] not null default '{}',
  model text,
  generated_at timestamptz not null default now(),
  generated_by uuid,
  primary key (property_id, locale)
);

alter table public.property_youtube enable row level security;
revoke all on public.property_youtube from anon;
grant select on public.property_youtube to authenticated;
grant all on public.property_youtube to service_role;

drop policy if exists "Staff read youtube texts" on public.property_youtube;
create policy "Staff read youtube texts" on public.property_youtube
  for select to authenticated using ((select private.is_staff((select auth.uid()))));
-- Written only by the server (service role) after the editor check.
