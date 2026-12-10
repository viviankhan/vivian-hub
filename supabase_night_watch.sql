-- supabase_night_watch.sql
-- ─────────────────────────────────────────────────────────────
-- "Hey, still using Claude? Bed by 12:05 AM for Coffee with Jillian at 9:00 AM.
-- Still to do: Shower and MCAT study."
--
-- Bloom saves tonight's bedtime here (the goodnight moment it works out, and
-- 8½ hours after it), when the time left runs short (the night routine and
-- tasks still to do), and what to say: why that bedtime, and what's left.
-- Each time the web-sync function reads the NextDNS log
-- (supabase_web_sync.sql, needed first), it checks whether an app is in use
-- in that window and, if so, sends a push (src/lib/nightWatch.js has the
-- rule). Your answer from the notification is saved here too, so the function
-- knows whether to check in 30 minutes later.
--
-- Run once in Supabase → SQL Editor. Safe to re-run. Then deploy again:
--     supabase functions deploy web-sync
-- The push uses the same keys as the other reminders (VAPID_PUBLIC_KEY,
-- VAPID_PRIVATE_KEY), set as secrets for the functions.
-- ─────────────────────────────────────────────────────────────

create table if not exists night_watch (
  user_id    uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  bed_at     timestamptz,          -- tonight's bedtime, from Bloom
  wake_at    timestamptz,          -- 8½ hours after it
  app        text,                 -- what the last push was about
  nudged_at  timestamptz,          -- when the last push went out
  pushes     integer not null default 0,   -- pushes since bed_at
  reply      text,                 -- 'tomorrow', 'urgent', 'planned' or 'done'
  reply_at   timestamptz,
  note       text,                 -- what you said you were doing
  updated_at timestamptz not null default now()
);
-- When the time left tonight runs short, what to say about it, and a plan you made.
alter table night_watch add column if not exists start_at    timestamptz;  -- bedtime minus what is still to do
alter table night_watch add column if not exists brief       jsonb;        -- { bed, why, todo: [] }, written by Bloom
alter table night_watch add column if not exists until_at    timestamptz;  -- "this first, until 11:45 PM"
alter table night_watch add column if not exists until_label text;         -- "11:45 PM"
alter table night_watch drop constraint if exists night_watch_reply_check;
alter table night_watch add constraint night_watch_reply_check check (reply in ('tomorrow', 'urgent', 'planned', 'done'));
alter table night_watch enable row level security;
drop policy if exists "Own night" on night_watch;
create policy "Own night" on night_watch for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
