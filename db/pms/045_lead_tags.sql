-- 045: Tags and page of a website lead (PMS → Aanvragen), so the nightly retry sends the same
-- tags to HighLevel as the first attempt. Tags: form, language, interest, country, page type,
-- source (Google, Facebook, …) and UTM campaign; see src/lib/lead-tags.ts.
-- Safe to run more than once.

alter table public.leads
  add column if not exists tags text[] not null default '{}',
  add column if not exists page text;
