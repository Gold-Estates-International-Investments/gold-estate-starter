-- =====================================================================
-- Gold Estates PMS — 012: fast row level security (same rules, faster)
--
-- Why: the policies called the role helpers once PER ROW (e.g. is_staff(auth.uid())
-- for each of the 7,000+ properties in a count, and for each of the 160,000+ photos),
-- and the "Edit …" policies were FOR ALL, so they also ran on every SELECT. That made
-- the PMS slow for signed-in users.
--
-- What changes (who may do what stays exactly the same):
--  - (select private.is_staff((select auth.uid()))) is evaluated ONCE per query
--    (an "initPlan") instead of once per row. This is the pattern Supabase recommends.
--  - "Is the property public?" for photos, texts and features is an inline EXISTS on
--    properties, which the planner turns into a fast join instead of a function per row.
--  - "Edit …" policies are split into insert / update / delete, so reading never pays for
--    the edit check; editors are checked once per query before the per-property check.
-- =====================================================================

-- ---------------------------------------------------------------- profiles
drop policy if exists "Users read own profile" on public.profiles;
create policy "Users read own profile" on public.profiles
  for select to authenticated using (id = (select auth.uid()));

drop policy if exists "Staff read all profiles" on public.profiles;
create policy "Staff read all profiles" on public.profiles
  for select to authenticated using ((select private.is_staff((select auth.uid()))));

drop policy if exists "Users update own profile" on public.profiles;
create policy "Users update own profile" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()) and active);

drop policy if exists "Admins manage profiles" on public.profiles;
create policy "Admins manage profiles" on public.profiles
  for all to authenticated
  using ((select private.has_role((select auth.uid()), 'admin')))
  with check ((select private.has_role((select auth.uid()), 'admin')));

-- ---------------------------------------------------------------- user_roles
drop policy if exists "Users read own roles" on public.user_roles;
create policy "Users read own roles" on public.user_roles
  for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists "Staff read all roles" on public.user_roles;
create policy "Staff read all roles" on public.user_roles
  for select to authenticated using ((select private.is_staff((select auth.uid()))));

drop policy if exists "Admins manage roles" on public.user_roles;
create policy "Admins manage roles" on public.user_roles
  for all to authenticated
  using ((select private.has_role((select auth.uid()), 'admin')))
  with check ((select private.has_role((select auth.uid()), 'admin')));

-- ---------------------------------------------------------------- small reference tables
drop policy if exists "Admins manage bootstrap list" on public.pms_bootstrap_admins;
create policy "Admins manage bootstrap list" on public.pms_bootstrap_admins
  for all to authenticated
  using ((select private.has_role((select auth.uid()), 'admin')))
  with check ((select private.has_role((select auth.uid()), 'admin')));

drop policy if exists "Editors manage locations" on public.locations;
create policy "Editors manage locations" on public.locations
  for all to authenticated
  using ((select private.is_editor((select auth.uid()))))
  with check ((select private.is_editor((select auth.uid()))));

drop policy if exists "Editors manage property types" on public.property_types;
create policy "Editors manage property types" on public.property_types
  for all to authenticated
  using ((select private.is_editor((select auth.uid()))))
  with check ((select private.is_editor((select auth.uid()))));

drop policy if exists "Editors manage features" on public.features;
create policy "Editors manage features" on public.features
  for all to authenticated
  using ((select private.is_editor((select auth.uid()))))
  with check ((select private.is_editor((select auth.uid()))));

-- ---------------------------------------------------------------- projects
drop policy if exists "Public read published projects" on public.projects;
create policy "Public read published projects" on public.projects
  for select using (published or (select private.is_staff((select auth.uid()))));

drop policy if exists "Editors manage projects" on public.projects;
create policy "Editors manage projects" on public.projects
  for all to authenticated
  using ((select private.is_editor((select auth.uid()))))
  with check ((select private.is_editor((select auth.uid()))));

-- ---------------------------------------------------------------- feeds and imports
drop policy if exists "Staff read feeds" on public.feeds;
create policy "Staff read feeds" on public.feeds
  for select to authenticated using ((select private.is_staff((select auth.uid()))));

drop policy if exists "Admins manage feeds" on public.feeds;
create policy "Admins manage feeds" on public.feeds
  for all to authenticated
  using ((select private.has_role((select auth.uid()), 'admin')))
  with check ((select private.has_role((select auth.uid()), 'admin')));

drop policy if exists "Staff read import runs" on public.import_runs;
create policy "Staff read import runs" on public.import_runs
  for select to authenticated using ((select private.is_staff((select auth.uid()))));

-- ---------------------------------------------------------------- properties
drop policy if exists "Staff read all properties" on public.properties;
create policy "Staff read all properties" on public.properties
  for select to authenticated using ((select private.is_staff((select auth.uid()))));

drop policy if exists "Editors insert properties" on public.properties;
create policy "Editors insert properties" on public.properties
  for insert to authenticated with check ((select private.is_editor((select auth.uid()))));

drop policy if exists "Editors update properties" on public.properties;
create policy "Editors update properties" on public.properties
  for update to authenticated
  using ((select private.is_editor((select auth.uid()))))
  with check ((select private.is_editor((select auth.uid()))));

drop policy if exists "Agents update own properties" on public.properties;
create policy "Agents update own properties" on public.properties
  for update to authenticated
  using ((select private.has_role((select auth.uid()), 'agent')) and agent_id = (select auth.uid()))
  with check ((select private.has_role((select auth.uid()), 'agent')) and agent_id = (select auth.uid()));

drop policy if exists "Admins delete properties" on public.properties;
create policy "Admins delete properties" on public.properties
  for delete to authenticated using ((select private.has_role((select auth.uid()), 'admin')));

-- ---------------------------------------------------------------- per-property child tables
-- Read: staff (once per query) or the property is public (inline join).
-- Write: editors (once per query) or the agent of that property (per row, rare).

-- property_translations
drop policy if exists "Read translations" on public.property_translations;
create policy "Read translations" on public.property_translations
  for select using (
    (select private.is_staff((select auth.uid())))
    or exists (
      select 1 from public.properties p
      where p.id = property_id and p.published and p.archived_at is null
    )
  );
drop policy if exists "Edit translations" on public.property_translations;
create policy "Insert translations" on public.property_translations
  for insert to authenticated
  with check ((select private.is_editor((select auth.uid()))) or private.can_edit_property(property_id));
create policy "Update translations" on public.property_translations
  for update to authenticated
  using ((select private.is_editor((select auth.uid()))) or private.can_edit_property(property_id))
  with check ((select private.is_editor((select auth.uid()))) or private.can_edit_property(property_id));
create policy "Delete translations" on public.property_translations
  for delete to authenticated
  using ((select private.is_editor((select auth.uid()))) or private.can_edit_property(property_id));

-- property_slug_history (read stays public)
drop policy if exists "Edit slug history" on public.property_slug_history;
create policy "Insert slug history" on public.property_slug_history
  for insert to authenticated
  with check ((select private.is_editor((select auth.uid()))) or private.can_edit_property(property_id));
create policy "Update slug history" on public.property_slug_history
  for update to authenticated
  using ((select private.is_editor((select auth.uid()))) or private.can_edit_property(property_id))
  with check ((select private.is_editor((select auth.uid()))) or private.can_edit_property(property_id));
create policy "Delete slug history" on public.property_slug_history
  for delete to authenticated
  using ((select private.is_editor((select auth.uid()))) or private.can_edit_property(property_id));

-- property_images
drop policy if exists "Read images" on public.property_images;
create policy "Read images" on public.property_images
  for select using (
    (select private.is_staff((select auth.uid())))
    or exists (
      select 1 from public.properties p
      where p.id = property_id and p.published and p.archived_at is null
    )
  );
drop policy if exists "Edit images" on public.property_images;
create policy "Insert images" on public.property_images
  for insert to authenticated
  with check ((select private.is_editor((select auth.uid()))) or private.can_edit_property(property_id));
create policy "Update images" on public.property_images
  for update to authenticated
  using ((select private.is_editor((select auth.uid()))) or private.can_edit_property(property_id))
  with check ((select private.is_editor((select auth.uid()))) or private.can_edit_property(property_id));
create policy "Delete images" on public.property_images
  for delete to authenticated
  using ((select private.is_editor((select auth.uid()))) or private.can_edit_property(property_id));

-- property_features
drop policy if exists "Read property features" on public.property_features;
create policy "Read property features" on public.property_features
  for select using (
    (select private.is_staff((select auth.uid())))
    or exists (
      select 1 from public.properties p
      where p.id = property_id and p.published and p.archived_at is null
    )
  );
drop policy if exists "Edit property features" on public.property_features;
create policy "Insert property features" on public.property_features
  for insert to authenticated
  with check ((select private.is_editor((select auth.uid()))) or private.can_edit_property(property_id));
create policy "Update property features" on public.property_features
  for update to authenticated
  using ((select private.is_editor((select auth.uid()))) or private.can_edit_property(property_id))
  with check ((select private.is_editor((select auth.uid()))) or private.can_edit_property(property_id));
create policy "Delete property features" on public.property_features
  for delete to authenticated
  using ((select private.is_editor((select auth.uid()))) or private.can_edit_property(property_id));

-- property_private
drop policy if exists "Staff read private data" on public.property_private;
create policy "Staff read private data" on public.property_private
  for select to authenticated using ((select private.is_staff((select auth.uid()))));
drop policy if exists "Edit private data" on public.property_private;
create policy "Insert private data" on public.property_private
  for insert to authenticated
  with check ((select private.is_editor((select auth.uid()))) or private.can_edit_property(property_id));
create policy "Update private data" on public.property_private
  for update to authenticated
  using ((select private.is_editor((select auth.uid()))) or private.can_edit_property(property_id))
  with check ((select private.is_editor((select auth.uid()))) or private.can_edit_property(property_id));
create policy "Delete private data" on public.property_private
  for delete to authenticated
  using ((select private.is_editor((select auth.uid()))) or private.can_edit_property(property_id));

-- property_changes
drop policy if exists "Staff read changes" on public.property_changes;
create policy "Staff read changes" on public.property_changes
  for select to authenticated using ((select private.is_staff((select auth.uid()))));
drop policy if exists "Staff write changes" on public.property_changes;
create policy "Staff write changes" on public.property_changes
  for insert to authenticated
  with check ((select private.is_staff((select auth.uid()))) and user_id = (select auth.uid()));

-- property_source_texts
drop policy if exists "Staff read source texts" on public.property_source_texts;
create policy "Staff read source texts" on public.property_source_texts
  for select to authenticated using ((select private.is_staff((select auth.uid()))));

-- pms_settings
drop policy if exists "Staff read settings" on public.pms_settings;
create policy "Staff read settings" on public.pms_settings
  for select to authenticated using ((select private.is_staff((select auth.uid()))));
drop policy if exists "Admins manage settings" on public.pms_settings;
create policy "Admins manage settings" on public.pms_settings
  for all to authenticated
  using ((select private.has_role((select auth.uid()), 'admin')))
  with check ((select private.has_role((select auth.uid()), 'admin')));

-- ---------------------------------------------------------------- storage
drop policy if exists "Editors upload property images" on storage.objects;
create policy "Editors upload property images" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'property-images' and (select private.is_editor((select auth.uid()))));
drop policy if exists "Editors update property images" on storage.objects;
create policy "Editors update property images" on storage.objects
  for update to authenticated
  using (bucket_id = 'property-images' and (select private.is_editor((select auth.uid()))));
drop policy if exists "Editors delete property images" on storage.objects;
create policy "Editors delete property images" on storage.objects
  for delete to authenticated
  using (bucket_id = 'property-images' and (select private.is_editor((select auth.uid()))));

-- Helps the list sort and the counts per text status in the PMS.
create index if not exists properties_source_text_status_idx
  on public.properties (source, text_status) where archived_at is null;
