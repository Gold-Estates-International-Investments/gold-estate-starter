-- =====================================================================
-- Gold Estates PMS — 008: unique texts (AI rewrite pipeline)
--
-- Feed texts are the same on every agency's website. They are now kept
-- apart, as *source* material only, in property_source_texts. The texts
-- shown on the website (property_translations) are written by the rewrite
-- pipeline (scripts/pms-import/rewrite.mjs) or by hand in the PMS.
--
-- properties.text_status:
--   pending  new property or its source text changed; needs a rewrite
--   queued   sent to the rewrite batch text_batch_id
--   done     unique texts available
--   failed   rewrite failed (see text_error); retried on the next run
-- =====================================================================

create table if not exists public.property_source_texts (
  property_id bigint not null references public.properties (id) on delete cascade,
  locale text not null,
  title text,
  description text,
  updated_at timestamptz not null default now(),
  primary key (property_id, locale)
);
alter table public.property_source_texts enable row level security;
create policy "Staff read source texts" on public.property_source_texts
  for select to authenticated using (private.is_staff(auth.uid()));

alter table public.properties
  add column if not exists text_source_hash text,
  add column if not exists text_status text not null default 'pending'
    check (text_status in ('pending', 'queued', 'done', 'failed')),
  add column if not exists text_batch_id text,
  -- Properties with the same source description share one rewritten description;
  -- text_group is the property ID that represents the group in the batch.
  add column if not exists text_group bigint,
  add column if not exists text_generated_at timestamptz,
  add column if not exists text_error text;

create index if not exists properties_text_status_idx on public.properties (text_status) where archived_at is null;

alter table public.property_translations
  add column if not exists origin text not null default 'feed'
    check (origin in ('feed', 'ai', 'manual', 'mediaelx'));
