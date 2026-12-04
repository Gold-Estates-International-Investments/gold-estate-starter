-- 086: Meta ads module (docs/meta-ads.md).
-- 1. Every lead keeps where it came from: Meta campaign, ad set, ad, lead form and leadgen ID,
--    click ID (fbclid/fbc/fbp) and UTM tags, plus the home it was about.
-- 2. The path to a sale per lead: GOAT contact, stage and status, and the moments it became
--    qualified, a viewing and a sale (from GOAT or set by hand in the PMS).
-- 3. Campaigns of the ad account (all, read-only copy), daily figures per campaign, the drafts
--    the PMS made (always paused) and the Conversions API events sent.
-- Staff read; the server writes (editors may set the milestones of a lead by hand).
-- Safe to run more than once.

-- 1 + 2: leads -----------------------------------------------------------------------------

alter table public.leads
  add column if not exists lead_source text,
  add column if not exists meta_campaign_id text,
  add column if not exists meta_adset_id text,
  add column if not exists meta_ad_id text,
  add column if not exists meta_form_id text,
  add column if not exists meta_leadgen_id text,
  add column if not exists fbclid text,
  add column if not exists fbc text,
  add column if not exists fbp text,
  add column if not exists utm_source text,
  add column if not exists utm_medium text,
  add column if not exists utm_campaign text,
  add column if not exists utm_content text,
  add column if not exists utm_term text,
  add column if not exists country text,
  add column if not exists property_id bigint references public.properties (id) on delete set null,
  add column if not exists goat_contact_id text,
  add column if not exists goat_stage text,
  add column if not exists goat_lead_status text,
  add column if not exists goat_synced_at timestamptz,
  add column if not exists qualified_at timestamptz,
  add column if not exists viewing_at timestamptz,
  add column if not exists sold_at timestamptz,
  add column if not exists sale_value numeric(14, 2),
  add column if not exists milestones_by text check (milestones_by in ('goat', 'manual'));

-- A Meta lead form lead is stored once.
create unique index if not exists leads_meta_leadgen_uidx on public.leads (meta_leadgen_id)
  where meta_leadgen_id is not null;
create index if not exists leads_meta_campaign_idx on public.leads (meta_campaign_id)
  where meta_campaign_id is not null;
create index if not exists leads_property_idx on public.leads (property_id)
  where property_id is not null;

-- Editors set a viewing or sale by hand (PMS → Meta-advertenties); the policy
-- "Editors mark leads handled" (065) already limits updates to editors.
grant update (qualified_at, viewing_at, sold_at, sale_value, milestones_by) on public.leads
  to authenticated;

-- 3: Meta ----------------------------------------------------------------------------------

-- Every campaign of the ad account (copy, refreshed by the sync). managed = the PMS may change it.
create table if not exists public.meta_campaigns (
  meta_id text primary key,
  name text not null,
  status text,
  effective_status text,
  objective text,
  daily_budget_cents int,
  created_time timestamptz,
  managed boolean not null default false,
  synced_at timestamptz not null default now()
);

-- Spend and results per campaign per day (all campaigns, also those not made by the PMS).
create table if not exists public.meta_insights_daily (
  day date not null,
  campaign_id text not null,
  spend numeric(12, 2) not null default 0,
  impressions bigint not null default 0,
  clicks bigint not null default 0,
  leads int not null default 0,
  synced_at timestamptz not null default now(),
  primary key (day, campaign_id)
);
create index if not exists meta_insights_campaign_idx on public.meta_insights_daily (campaign_id, day);

-- Drafts made from a home: campaign + ad set + ad, always PAUSED. demo = no token, nothing sent.
create table if not exists public.meta_drafts (
  id bigint generated always as identity primary key,
  property_id bigint references public.properties (id) on delete set null,
  name text not null check (name like '[PMS] %'),
  daily_budget_cents int not null check (daily_budget_cents between 100 and 5000),
  destination text not null default 'website' check (destination in ('website', 'form')),
  lead_form_id text,
  headline text,
  primary_text text,
  link_url text,
  image_url text,
  meta_campaign_id text,
  meta_adset_id text,
  meta_ad_id text,
  meta_creative_id text,
  status text not null default 'created' check (status in ('created', 'demo', 'failed', 'paused')),
  error text,
  demo boolean not null default false,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists meta_drafts_property_idx on public.meta_drafts (property_id);
create index if not exists meta_drafts_campaign_idx on public.meta_drafts (meta_campaign_id);

-- Conversions API events (one per lead and event; event_id is what Meta deduplicates on).
create table if not exists public.meta_capi_events (
  id bigint generated always as identity primary key,
  lead_id bigint not null references public.leads (id) on delete cascade,
  event_name text not null,
  event_id text not null unique,
  event_time timestamptz not null,
  status text not null check (status in ('sent', 'failed', 'too_old', 'demo')),
  error text,
  created_at timestamptz not null default now()
);
create index if not exists meta_capi_lead_idx on public.meta_capi_events (lead_id);

do $$
declare t text;
begin
  foreach t in array array['meta_campaigns', 'meta_insights_daily', 'meta_drafts', 'meta_capi_events'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('drop policy if exists %I on public.%I', t || '_staff', t);
    execute format(
      'create policy %I on public.%I for select to authenticated using ((select private.is_staff((select auth.uid()))))',
      t || '_staff', t);
  end loop;
end $$;

notify pgrst, 'reload schema';
