-- 044: Fixed search path for private.pick_i18n (Supabase advisor "Function Search Path
-- Mutable"). The function only uses built-in functions, so an empty search path is safe.
-- The other advisor warnings ("Public Can Execute SECURITY DEFINER Function") are intended:
-- the website calls those functions for every visitor and each one returns public data only.
-- Safe to run more than once.

alter function private.pick_i18n(jsonb, text) set search_path = '';
