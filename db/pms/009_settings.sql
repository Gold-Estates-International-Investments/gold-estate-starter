-- =====================================================================
-- Gold Estates PMS — 009: PMS settings
--
-- Small key/value settings that admins change in the PMS and the nightly
-- jobs read through the import URL, e.g.:
--   rewrite_enabled  true/false  rewrite unique texts automatically every night
--   rewrite_request  {"limit": 20, "requested_at": "..."}  one-off run (pilot)
-- =====================================================================

create table if not exists public.pms_settings (
  key text primary key,
  value jsonb not null,
  updated_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now()
);

alter table public.pms_settings enable row level security;

create policy "Staff read settings" on public.pms_settings
  for select to authenticated using (private.is_staff(auth.uid()));
create policy "Admins manage settings" on public.pms_settings
  for all to authenticated
  using (private.has_role(auth.uid(), 'admin'))
  with check (private.has_role(auth.uid(), 'admin'));

insert into public.pms_settings (key, value)
values ('rewrite_enabled', 'false'::jsonb)
on conflict (key) do nothing;
