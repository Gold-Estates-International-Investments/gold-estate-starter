-- 023: Dubai – six more developers on the website.
--
-- The import (scripts/dubai-import) now also reads DAMAC, Binghatti, Samana, Imtiaz, Danube and
-- Beyond from their own websites. This switches their feeds on. Sobha stays off: its site
-- blocks automated visitors (ask Sobha for a broker feed).
-- Safe to run more than once.

update public.feeds
set active = true,
    notes = case prefix
      when 'DXB-DMC' then 'Projects from damacproperties.com (Dubai only; London and other countries left out).'
      when 'DXB-BNG' then 'Projects from binghatti.com.'
      when 'DXB-SMN' then 'Projects from samanadevelopers.com; sold-out projects left out.'
      when 'DXB-IMZ' then 'Projects from imtiaz.ae.'
      when 'DXB-DNB' then 'Projects from danubeproperties.com (read through its WordPress API).'
      when 'DXB-BYD' then 'Projects from beyonddevelopments.ae; offices and shops left out.'
    end,
    url = case prefix
      when 'DXB-DNB' then 'https://www.danubeproperties.com/portfolio/'
      else url
    end
where prefix in ('DXB-DMC', 'DXB-BNG', 'DXB-SMN', 'DXB-IMZ', 'DXB-DNB', 'DXB-BYD');
