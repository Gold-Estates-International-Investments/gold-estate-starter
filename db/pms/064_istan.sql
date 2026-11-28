-- 064: three homes of feed 4 had "Istanbul" as town and zone: they are in Istán (above
-- Marbella, province of Málaga; their own titles say so). The import corrects this from now on
-- (src/lib/pms/import.server.ts PLACE_FIXES); this fixes the homes already in the PMS.
-- Safe to run more than once.
update public.properties
set town = case when lower(trim(town)) = 'istanbul' then 'Istán' else town end,
    area = case when lower(trim(area)) = 'istanbul' then 'Istán' else area end
where (lower(trim(town)) = 'istanbul' or lower(trim(area)) = 'istanbul')
  and province ilike 'm_laga';
