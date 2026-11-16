-- 038: Dubai from Alnair only – switch off the old per-developer feeds.
--
-- Run AFTER the first Alnair import (037 + "Dubai" run): the projects read from the
-- developers' own websites (Emaar, Ellington, DAMAC, Binghatti, Samana, Imtiaz, Danube,
-- Beyond) and the hand-kept Sobha list are archived; Alnair now brings these developers.
-- Archived homes stay in the PMS (filter "Gearchiveerd") and can be restored.
-- Safe to run more than once.

update public.feeds
set active = false,
    notes = 'Replaced by Dubai – Alnair (038).'
where prefix in ('DXB-EMR', 'DXB-ELL', 'DXB-DMC', 'DXB-SBH', 'DXB-BNG', 'DXB-SMN', 'DXB-IMZ', 'DXB-DNB', 'DXB-BYD');

update public.properties p
set archived_at = now(),
    published = false
from public.feeds f
where p.feed_id = f.id
  and f.prefix in ('DXB-EMR', 'DXB-ELL', 'DXB-DMC', 'DXB-SBH', 'DXB-BNG', 'DXB-SMN', 'DXB-IMZ', 'DXB-DNB', 'DXB-BYD')
  and p.archived_at is null;
