-- =====================================================================
-- Gold Estates PMS — 016: correct location of the Pure Sea homes (Playa del Torres)
--
-- GE_APP_ALICA_I7475 (old ref. GE-PS 2.07_RS) had coordinates from the Mediaelx export about
-- 30 km inland (38.790228, -0.180493). The other Pure Sea home in the same building,
-- GE_APP_ALICA_I7472 (GE-PS 2.03_RS), is at 38.51712, -0.195728, which matches the other
-- homes on Playa del Torres. Both available units and the Pure Sea units that had no
-- coordinates at all get that location. Every change is logged in property_changes.
-- =====================================================================

with target as (
  select p.id, p.lat as old_lat, p.lng as old_lng
  from public.properties p
  where p.project_id = (select project_id from public.properties where reference = 'GE_APP_ALICA_I7472')
    and (p.reference = 'GE_APP_ALICA_I7475' or p.lat is null or p.lng is null)
),
upd as (
  update public.properties p
  set lat = 38.51712, lng = -0.195728, updated_at = now()
  from target t
  where p.id = t.id
  returning p.id, t.old_lat, t.old_lng
)
insert into public.property_changes (property_id, action, changes)
select id, 'updated',
  jsonb_build_object(
    'lat', jsonb_build_object('from', old_lat, 'to', 38.51712),
    'lng', jsonb_build_object('from', old_lng, 'to', -0.195728),
    'note', 'Location corrected to the Pure Sea building (db/pms/016)'
  )
from upd;