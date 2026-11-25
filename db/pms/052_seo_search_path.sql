-- 052: Fixed search_path for the SEO helper functions (Supabase advisor "Function Search Path
-- Mutable"). They only use built-in functions and each other (schema-qualified).
alter function private.seo_path(text) set search_path = '';
alter function private.seo_lang(text) set search_path = '';
alter function private.seo_kind(text) set search_path = '';
alter function private.seo_is_question(text) set search_path = '';
