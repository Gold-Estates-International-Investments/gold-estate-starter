-- =====================================================================
-- Gold Estates PMS — 019: location of the Blue Line Residence homes (Villajoyosa)
--
-- The Blue Line units imported from Mediaelx had no coordinates (only GE_APP_ALICA_I7474 had,
-- and it was right). Location confirmed on Google Maps (Blue Line Apartment Hotel):
-- 38.5008251, -0.2419155. Units of the Blue Line project without coordinates get it; units
-- that already have coordinates are left alone. Every change is logged in property_changes.
-- =====================================================================

with target as (
  select p.id
  from public.properties p
  where p.project_id = (select project_id from public.properties where reference = 'GE_APP_ALICA_I7474')
    and (p.lat is null or p.lng is null)
),
upd as (
  update public.properties p
  set lat = 38.5008251, lng = -0.2419155, updated_at = now()
  from target t
  where p.id = t.id
  returning p.id
)
insert into public.property_changes (property_id, action, changes)
select id, 'updated',
  jsonb_build_object(
    'lat', jsonb_build_object('from', null, 'to', 38.5008251),
    'lng', jsonb_build_object('from', null, 'to', -0.2419155),
    'note', 'Location of Blue Line Residence (db/pms/019)'
  )
from upd;