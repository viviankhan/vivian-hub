-- supabase_owntracks_regions.sql
-- ─────────────────────────────────────────────────────────────
-- Bloom's places and OwnTracks' regions, kept the same.
--
-- 1. place_regions: your places as OwnTracks regions (name, pin, radius),
--    written by the app whenever they change. The place-hook function hands
--    them to OwnTracks in its reply to the next location report, so the app's
--    regions are the same circles Bloom matches your tasks against.
--
-- 2. place_events takes two more kinds, 'enter' and 'exit': OwnTracks crossing
--    one of those regions. A stop then starts and ends at the moment you
--    cross, instead of at the next check-in from somewhere else.
--
-- 3. bloom_user_at (used by "remind me at its time if I'm already there")
--    reads those too: after an exit you aren't there any more.
--
-- Run once in Supabase → SQL Editor, after supabase_place_hooks.sql and
-- supabase_arrival_reminders.sql. Safe to re-run. Then:
--     supabase functions deploy place-hook
-- ─────────────────────────────────────────────────────────────

create table if not exists place_regions (
  user_id    uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  -- [{ "_type": "waypoint", "desc", "lat", "lon", "rad", "tst", "rid" }]
  regions    jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now(),
  -- When place-hook last handed them to OwnTracks (null = not yet).
  sent_at    timestamptz
);
alter table place_regions enable row level security;
drop policy if exists "Own regions" on place_regions;
create policy "Own regions" on place_regions for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

alter table place_events drop constraint if exists place_events_kind_check;
alter table place_events add constraint place_events_kind_check check (
  (kind in ('arrive', 'leave') and task_id is not null)
  or (kind in ('ping', 'enter', 'exit') and lat between -90 and 90 and lng between -180 and 180));

-- Is this person at the place right now? Their latest check-in or region
-- crossing says where they are until the next one; if that was leaving a
-- region, they're on the move.
create or replace function bloom_user_at(p_user uuid, p_place jsonb)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((
    select e.kind <> 'exit'
       and bloom_meters(e.lat, e.lng, (p_place->>'lat')::float8, (p_place->>'lng')::float8)
             <= coalesce((p_place->>'radius')::float8, 150) + 50
    from place_events e
    where e.user_id = p_user and e.kind in ('ping', 'enter', 'exit') and e.lat is not null
    order by e.at desc limit 1), false)
$$;
revoke all on function bloom_user_at(uuid, jsonb) from public, anon, authenticated;
grant execute on function bloom_user_at(uuid, jsonb) to service_role;

notify pgrst, 'reload schema';
