-- 065: website leads checked against HighLevel and GOAT (PMS → Aanvragen).
-- A lead that reached HighLevel another way (XMS Messenger, GOAT) while our own direct send
-- failed is marked 'found' instead of staying 'failed'. GOAT status per lead. Staff can mark a
-- lead as handled ("gevonden / afgehandeld"), so only the leads that are really missing remain.
-- Safe to run more than once.

alter table public.leads drop constraint if exists leads_crm_status_check;
alter table public.leads add constraint leads_crm_status_check
  check (crm_status in ('pending', 'sent', 'failed', 'found'));

alter table public.leads
  add column if not exists crm_checked_at timestamptz,
  add column if not exists goat_status text check (goat_status in ('found', 'missing', 'error')),
  add column if not exists goat_note text,
  add column if not exists goat_checked_at timestamptz,
  add column if not exists handled_at timestamptz,
  add column if not exists handled_by uuid;

-- Staff mark a lead handled from the PMS (the browser updates only these two columns).
grant update (handled_at, handled_by) on public.leads to authenticated;
drop policy if exists "Editors mark leads handled" on public.leads;
create policy "Editors mark leads handled" on public.leads
  for update to authenticated
  using ((select private.is_editor((select auth.uid()))))
  with check ((select private.is_editor((select auth.uid()))));
