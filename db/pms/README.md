# PMS database schema

SQL for the Gold Estates PMS (`/pms-admin`).

Cloud does **not** run SQL files that arrive through Git Sync. Each file here
must be applied once, in order, through the Cloud migration tool (ask the
AI Studio builder to apply it) or via **More → Cloud → SQL**. After that, Cloud
records it under `supabase/migrations/` and regenerates
`src/integrations/supabase/types.ts`.

| File | Contents | Applied |
| --- | --- | --- |
| `001_pms_core.sql` | Users and roles, properties, translations, images, features, locations, projects, feeds, import runs, audit log, RLS, `property-images` bucket | no |

## Notes

- `properties.id` keeps the original Mediaelx ID. New properties start at 1,000,000.
- Everyone who signs up gets a profile but **no role**, so they see nothing in the
  PMS until an admin gives them one. `bruno@gold-estates.be` becomes admin
  automatically (table `pms_bootstrap_admins`).
