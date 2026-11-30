-- ════════════════════════════════════════════════════════════════════════
--  Bloom — reminder health check, fewer false alarms (run once, after
--  supabase_arrival_reminders.sql; safe to re-run)
-- ════════════════════════════════════════════════════════════════════════
-- Replaces reminder_health() from supabase_reminders_hardening.sql:
--
--  1. `stuck` no longer counts "when I get there" reminders (kind 'arrive').
--     Those wait, unsent, from `at` until `until` for a check-in at the place,
--     so one waiting correctly looked "past due" and opened a "1 reminder
--     stuck" issue each time one was set (Nov 10 to Nov 20, 2026).
--
--  2. Adds `read_only`: true when the database refuses writes. Supabase puts
--     the database in read-only mode when its disk fills up; that happened
--     Nov 20 to 27, 2026, and no reminders could be sent the whole time.
--     The Reminder health action reports it by name.
-- ════════════════════════════════════════════════════════════════════════

create or replace function reminder_health()
returns jsonb
language sql
security definer
set search_path = public
as $$
  with calls as (
    select status_code, content
    from net._http_response
    where created > now() - interval '30 minutes'
  )
  select jsonb_build_object(
    'checked_at',    now(),
    'cron_active',   coalesce((select bool_and(active) from cron.job where jobname = 'bloom-send-reminders'), false),
    'runs',          (select count(*) from calls),
    'ok_runs',       (select count(*) from calls where status_code = 200),
    'error_runs',    (select count(*) from calls where status_code is distinct from 200),
    'last_error',    (select left(content, 300) from calls where status_code >= 400 limit 1),
    'sent',          (select coalesce(sum((content::jsonb ->> 'sent')::int), 0) from calls
                       where status_code = 200 and content like '{%'),
    'failed_pushes', (select coalesce(sum((content::jsonb ->> 'failed')::int), 0) from calls
                       where status_code = 200 and content like '{%'),
    -- Time reminders only: an arrival reminder is meant to sit unsent until it
    -- fires or its `until` passes (send-reminders retires it then).
    'stuck',         (select count(*) from scheduled_pushes
                       where sent = false and kind <> 'arrive'
                         and at < now() - interval '3 minutes'),
    'read_only',     current_setting('default_transaction_read_only') = 'on' or pg_is_in_recovery(),
    'devices',       (select count(*) from push_subscriptions)
  );
$$;
revoke all on function reminder_health() from public, anon, authenticated;
grant execute on function reminder_health() to service_role;
