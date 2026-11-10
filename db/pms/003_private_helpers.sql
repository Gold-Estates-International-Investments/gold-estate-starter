-- =====================================================================
-- Gold Estates PMS — 003: move SECURITY DEFINER helpers to a private schema
--
-- After 002, Cloud still reports 7 warnings: the role helpers in "public"
-- can be called through /rest/v1/rpc by anon/authenticated. Policies need
-- those roles to be able to *execute* them, but nobody needs to reach them
-- through the API. Moving them to a schema that the API does not expose
-- removes the warnings without changing any access rule.
--
-- RLS policies and the auth trigger reference functions by OID, so they
-- keep working after the move.
-- =====================================================================

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to anon, authenticated, service_role;

alter function public.handle_new_user() set schema private;
alter function public.has_role(uuid, public.app_role) set schema private;
alter function public.is_staff(uuid) set schema private;
alter function public.is_editor(uuid) set schema private;
alter function public.is_property_public(bigint) set schema private;
alter function public.can_edit_property(bigint) set schema private;

-- Its body referred to public.is_editor / public.has_role; point it at private.
-- (create or replace keeps the OID, so the policies that use it are unaffected.)
create or replace function private.can_edit_property(_property_id bigint)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select private.is_editor(auth.uid())
    or exists (
      select 1 from public.properties p
      where p.id = _property_id
        and p.agent_id = auth.uid()
        and private.has_role(auth.uid(), 'agent')
    )
$$;

-- Execute rights stay exactly as set in 002.
revoke all on function private.handle_new_user() from public, anon, authenticated;
revoke all on function private.has_role(uuid, public.app_role) from public, anon;
revoke all on function private.is_editor(uuid) from public, anon;
revoke all on function private.can_edit_property(bigint) from public, anon;
revoke all on function private.is_staff(uuid) from public;
revoke all on function private.is_property_public(bigint) from public;

grant execute on function private.has_role(uuid, public.app_role) to authenticated, service_role;
grant execute on function private.is_editor(uuid) to authenticated, service_role;
grant execute on function private.can_edit_property(bigint) to authenticated, service_role;
grant execute on function private.is_staff(uuid) to anon, authenticated, service_role;
grant execute on function private.is_property_public(bigint) to anon, authenticated, service_role;
