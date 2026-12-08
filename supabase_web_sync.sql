-- supabase_web_sync.sql
-- ─────────────────────────────────────────────────────────────
-- Websites and services your phone talks to, from a DNS log.
--
-- An iPhone won't let any app see which sites you visit. A DNS service
-- (NextDNS) installed as a settings profile sees every site and service the
-- phone contacts, from every app and browser, and keeps a log that can be read
-- back with an API key. The web-sync function reads that log on a timer and
-- stores, per five minutes, how many lookups each site got. Bloom shows it per
-- day (lib/web.js). It knows the site, never the page.
--
-- Run once in Supabase → SQL Editor. Safe to re-run. Then deploy:
--     supabase functions deploy web-sync
-- ─────────────────────────────────────────────────────────────

-- Whose log to read. Written from Bloom's settings; the key stays in your own row.
create table if not exists web_sync_sources (
  user_id    uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  profile_id text not null,
  api_key    text not null,
  cursor_at  timestamptz,
  last_ok    timestamptz,
  last_error text,
  created_at timestamptz not null default now()
);
alter table web_sync_sources enable row level security;
drop policy if exists "Own source" on web_sync_sources;
create policy "Own source" on web_sync_sources for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- One row per person, five-minute bucket and site.
create table if not exists web_visits (
  user_id uuid not null references auth.users (id) on delete cascade,
  bucket  timestamptz not null,
  root    text not null,
  n       integer not null default 1,
  primary key (user_id, bucket, root)
);
create index if not exists idx_web_visits_user_bucket on web_visits (user_id, bucket desc);
alter table web_visits enable row level security;
drop policy if exists "Own visits: read" on web_visits;
create policy "Own visits: read" on web_visits for select to authenticated using (user_id = auth.uid());

-- ── The timer ───────────────────────────────────────────────────────────
-- Every 15 minutes, the same way the tutor sync runs:
--
--   select cron.schedule('bloom-web-sync', '7,22,37,52 * * * *', $job$
--     select net.http_post(
--       url := 'https://<PROJECT-REF>.supabase.co/functions/v1/web-sync',
--       headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer <ANON-KEY>'),
--       body := '{}'::jsonb, timeout_milliseconds := 30000);
--   $job$);
