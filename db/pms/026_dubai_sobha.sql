-- 026: Dubai – Sobha Realty projects (kept by hand).
--
-- Sobha's website blocks automated visitors, so its projects come from
-- scripts/dubai-import/sobha.json (public figures, indicative). There are no photos yet: the
-- projects arrive offline in the PMS. Upload photos per project (Panden → the project →
-- Foto's) and switch it online. Photos added by hand are kept by the nightly import.
-- Safe to run more than once.

update public.feeds
set active = true,
    auto_publish = false,
    notes = 'Kept by hand in scripts/dubai-import/sobha.json (Sobha blocks automated visitors). Arrives offline: add photos in the PMS, then switch online. Ask Sobha for a price list or feed.'
where prefix = 'DXB-SBH';
