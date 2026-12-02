-- supabase_tutor_sync.sql
-- ─────────────────────────────────────────────────────────────
-- Study sessions logged by an AI tutor show up on your day.
--
-- The tutor (any assistant) writes each session into a Google Sheet. The
-- tutor-sync function reads that sheet on a timer and hands each finished
-- session to tutor_sync_apply() below, which writes ONE plain dated item:
-- start time, length, a title, and a description of what was done. Nothing is
-- tied to a repeating task. A session is written once and rewritten only if
-- its row in the sheet changes, so edits you make in Bloom are left alone.
--
-- Run once in Supabase → SQL Editor. Safe to re-run. Then add your sheet (see
-- the bottom of this file) and deploy the function:
--     supabase functions deploy tutor-sync
-- ─────────────────────────────────────────────────────────────

-- Whose sheet to read. `slots` gives each slot's usual start time and length,
-- used only when the sheet has no start time or minutes for a session.
create table if not exists tutor_sync_sources (
  user_id         uuid primary key references auth.users (id) on delete cascade,
  sheet_id        text not null,
  session_log_gid text not null,
  bloom_sync_gid  text not null,
  slots           jsonb not null default '{"morning": {"time": "07:00", "mins": 30}, "lunch": {"time": "12:00", "mins": 30}, "night": {"time": "18:30", "mins": 30}, "dinner": {"time": "19:15", "mins": 30}}'::jsonb,
  cat             text not null default 'study',
  created_at      timestamptz not null default now()
);
alter table tutor_sync_sources enable row level security;
drop policy if exists "Own source" on tutor_sync_sources;
create policy "Own source" on tutor_sync_sources for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Which sessions are already in Bloom, and what they looked like when written.
create table if not exists tutor_sync_sessions (
  user_id       uuid not null references auth.users (id) on delete cascade,
  session_id    text not null,
  hash          text not null,
  commitment_id text not null,
  synced_at     timestamptz not null default now(),
  primary key (user_id, session_id)
);
alter table tutor_sync_sessions enable row level security;
drop policy if exists "Own synced sessions: read" on tutor_sync_sessions;
create policy "Own synced sessions: read" on tutor_sync_sessions for select to authenticated using (user_id = auth.uid());

-- Write (or rewrite) one session as a dated item. Returns what happened:
-- created | updated | unchanged | skipped (no time known for an extra session).
create or replace function tutor_sync_apply(p_user uuid, p_session jsonb)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_src   tutor_sync_sources;
  v_id    text := p_session->>'session_id';
  v_slot  jsonb;
  v_time  time;
  v_mins  int;
  v_cid   text;
  v_seen  tutor_sync_sessions;
  v_meta  jsonb;
begin
  select * into v_src from tutor_sync_sources where user_id = p_user;
  if not found or v_id is null or (p_session->>'date') is null then return 'skipped'; end if;

  select * into v_seen from tutor_sync_sessions where user_id = p_user and session_id = v_id;
  if found and v_seen.hash = p_session->>'hash' then return 'unchanged'; end if;

  v_slot := v_src.slots -> (p_session->>'slot');
  v_time := coalesce(nullif(p_session->>'start', ''), v_slot->>'time')::time;
  v_mins := coalesce(nullif(p_session->>'minutes', '')::int, (v_slot->>'mins')::int, 30);
  if v_time is null then return 'skipped'; end if;

  v_cid := 'c-mcat-' || v_id;
  update commitments set text = left(p_session->>'title', 200), date = (p_session->>'date')::date, time = v_time,
         duration_mins = v_mins, cat = v_src.cat, done = true, updated_at = now()
   where user_id = p_user and id = v_cid;
  if not found then
    insert into commitments (id, text, date, time, duration_mins, cat, done, user_id)
    values (v_cid, left(p_session->>'title', 200), (p_session->>'date')::date, v_time, v_mins, v_src.cat, true, p_user);
  end if;

  -- The app keeps a done item in both places.
  update task_completions set done = true, updated_at = now() where user_id = p_user and storage_key = v_cid;
  if not found then
    insert into task_completions (storage_key, done, user_id) values (v_cid, true, p_user);
  end if;

  -- The description lives in the commitment_meta blob. Merged in place, so
  -- nothing else in the blob is touched. (An app that is open while this runs
  -- can write its older copy back over it; the title still says what it was.)
  v_meta := jsonb_build_object('description', left(coalesce(p_session->>'description', ''), 2000), 'icon', 'glyph:gradcap', 'subtasks', '[]'::jsonb);
  update kv_store set value = coalesce(value, '{}'::jsonb) || jsonb_build_object(v_cid, coalesce(value -> v_cid, '{}'::jsonb) || v_meta), updated_at = now()
   where user_id = p_user and key = 'commitment_meta';
  if not found then
    insert into kv_store (key, value, user_id) values ('commitment_meta', jsonb_build_object(v_cid, v_meta), p_user);
  end if;

  insert into tutor_sync_sessions (user_id, session_id, hash, commitment_id)
  values (p_user, v_id, p_session->>'hash', v_cid)
  on conflict (user_id, session_id) do update set hash = excluded.hash, synced_at = now();
  return case when v_seen.session_id is null then 'created' else 'updated' end;
end $$;
revoke all on function tutor_sync_apply(uuid, jsonb) from public, anon, authenticated;
grant execute on function tutor_sync_apply(uuid, jsonb) to service_role;

-- ── Your sheet ──────────────────────────────────────────────────────────
-- Signed in as yourself in the SQL editor's "run as" picker, or with your
-- user id in place of auth.uid(). The gid is the number after "gid=" in the
-- sheet's address when that tab is open.
--
--   insert into tutor_sync_sources (user_id, sheet_id, session_log_gid, bloom_sync_gid)
--   values (auth.uid(), '<sheet id>', '<Session log gid>', '<Bloom sync gid>');
--
-- ── The timer ───────────────────────────────────────────────────────────
-- Every 15 minutes, with the same key the reminders job uses:
--
--   select cron.schedule('bloom-tutor-sync', '*/15 * * * *', $job$
--     select net.http_post(
--       url := 'https://<PROJECT-REF>.supabase.co/functions/v1/tutor-sync',
--       headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer <ANON-KEY>'),
--       body := '{}'::jsonb, timeout_milliseconds := 30000);
--   $job$);
