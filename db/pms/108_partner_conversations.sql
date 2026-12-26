-- 108: partner conversations (Bruno, 26 Dec 2026). Whoever answers a partner mail gets no
-- standard reminder any more but an answer, and later a friendly follow-up on that answer, until
-- the link is online or they decline. scripts/outreach/conversations.mjs puts the answer ready as
-- a draft in Bruno's Gmail (he sends it himself) and sends the follow-ups automatically. Needs 096. Safe to run more than once.

alter table public.link_prospects
  add column if not exists reply_from text,            -- the address that answered (often not the one we mailed)
  add column if not exists reply_kind text,            -- 'ja', 'vraag', 'later', 'neen', 'overig'
  add column if not exists reply_summary text,         -- Dutch, one or two sentences
  add column if not exists reply_todo text,            -- what Bruno has to do or decide, Dutch
  add column if not exists answered_at timestamptz,    -- Bruno's own last mail after their answer
  add column if not exists draft_at timestamptz,       -- last draft put ready in Gmail
  add column if not exists followups int not null default 0; -- follow-ups on our answer so far (max 3)

alter table public.link_prospects drop constraint if exists link_prospects_reply_kind_check;
alter table public.link_prospects add constraint link_prospects_reply_kind_check
  check (reply_kind is null or reply_kind in ('ja', 'vraag', 'later', 'neen', 'overig'));

create index if not exists link_prospects_replied_idx
  on public.link_prospects (replied_at) where replied_at is not null;
