-- supabase_night_watch.sql
-- ─────────────────────────────────────────────────────────────
-- After bedtime, "Hey, get off Claude. Can it wait for tomorrow?"
--
-- Bloom saves tonight's bedtime here (the goodnight moment it works out, and
-- 8½ hours after it). Each time the web-sync function reads the NextDNS log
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
  reply      text check (reply in ('tomorrow', 'urgent')),
  reply_at   timestamptz,
  note       text,                 -- what you said you were doing
  updated_at timestamptz not null default now()
);
alter table night_watch enable row level security;
drop policy if exists "Own night" on night_watch;
create policy "Own night" on night_watch for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
