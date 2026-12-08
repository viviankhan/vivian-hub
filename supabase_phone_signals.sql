-- supabase_phone_signals.sql
-- ─────────────────────────────────────────────────────────────
-- Phone signals: when the phone is in use, so Bloom can tell when you went to
-- bed and when you got up.
--
-- A web app can't see the phone's screen. A Shortcuts automation can say so
-- instead ("when I open Instagram", "when my alarm is stopped", "when Sleep
-- turns on") by opening the place-hook link with &s=<signal>. Each lands here
-- as a place_events row of kind 'signal', with the signal's name in task_id
-- (active | awake | asleep | plug | unplug). lib/sleep.js reads them.
--
-- Run once in Supabase → SQL Editor, after supabase_place_hooks.sql. Safe to
-- re-run. Then redeploy the function:   supabase functions deploy place-hook
-- ─────────────────────────────────────────────────────────────

alter table place_events drop constraint if exists place_events_kind_check;
alter table place_events add constraint place_events_kind_check check (
  (kind in ('arrive', 'leave') and task_id is not null)
  or (kind = 'ping' and lat between -90 and 90 and lng between -180 and 180)
  -- Any signal name: app use arrives as "open:Instagram" / "close:Instagram".
  or (kind = 'signal' and task_id is not null and length(task_id) <= 60));
