alter table public.leads
  add column if not exists tags text[] not null default '{}',
  add column if not exists page text;