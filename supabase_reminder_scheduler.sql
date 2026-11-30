-- ════════════════════════════════════════════════════════════════════════
--  Bloom — wake the reminder sender only when a reminder is due
--  (run once, after supabase_reminder_health_v2.sql; safe to re-run)
-- ════════════════════════════════════════════════════════════════════════
--
--  Before: the bloom-send-reminders cron job ran every minute, all day, and
--  every run wrote to the database: pg_cron logs each run in
--  cron.job_run_details (cron.log_run is a server-start setting Supabase
--  manages, so it can't be turned off from here), and each run queued an HTTP
--  call to send-reminders. With archive_timeout at 2 minutes, any write in a
--  2-minute window makes Postgres seal and archive a 16 MB WAL file, so the
--  idle job alone sealed about 30 of them an hour, around the clock. That disk
--  traffic is the most likely reason the database kept running out of disk IO
--  budget and going unreachable.
--
--  After: the job sleeps until the next reminder's minute.
--
--  1. bloom_sync_reminder_schedule() points the job at the minute of the
--     earliest unsent time reminder (an exact "M H D Mo *" schedule), switches
--     it to every minute when that minute is now or next, and pauses the job
--     when nothing is queued. It changes cron.job only when the schedule
--     really needs to change.
--
--  2. A statement trigger on scheduled_pushes runs it after every change, so
--     the schedule follows the queue: the app queueing reminders, a run
--     claiming them (marks them sent), a failed push handed back unsent
--     (wakes the job every minute to retry, as before), cleanup.
--
--  3. The job now runs bloom_reminder_tick(<the old http_post call>): if a time
--     reminder is due it makes the call and stays on every minute until the
--     run has claimed it; if nothing is due it just re-syncs the schedule.
--     The call text (URL and anon key) is taken from the existing job, so it
--     never has to be written into this file.
--
--  4. reminder_health() re-syncs the schedule each time the Reminder health
--     action checks (every 30 min), which repairs a wrong schedule even if a
--     trigger were somehow missed, and no longer treats "no runs in the last
--     30 minutes" as an outage when nothing was due.
--
--  5. The nightly history trim also removes runs that never recorded an end
--     time (they piled up from Sep 2026 because end_time was null).
--
--  "When I get there" reminders (kind 'arrive') don't use this job at all:
--  place-hook sends them the moment a check-in arrives. Their time-based twin
--  (kind 'time', with a place) is a normal time reminder and is scheduled.
--  cron.timezone is GMT on Supabase; the schedule is built in that zone.
-- ════════════════════════════════════════════════════════════════════════


-- ── 1 · point the job at the next due minute ───────────────────────────────
create or replace function bloom_sync_reminder_schedule()
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  j        record;
  nxt      timestamptz;
  want     text;
  want_on  boolean;
  tz       text := coalesce(nullif(current_setting('cron.timezone', true), ''), 'GMT');
  this_min timestamptz := date_trunc('minute', now());
  local_ts timestamp;
begin
  -- One schedule change at a time, each seeing the others' committed changes,
  -- so two writers to the queue can't leave the job pointed at the wrong minute.
  perform pg_advisory_xact_lock(hashtext('bloom-send-reminders'));

  select jobid, schedule, active into j from cron.job where jobname = 'bloom-send-reminders';
  if not found then return 'missing'; end if;

  select min(at) into nxt from scheduled_pushes where sent = false and kind <> 'arrive';

  if nxt is null then
    -- Nothing queued: pause, keep whatever schedule it had.
    want := j.schedule; want_on := false;
  else
    -- The first whole minute at or after the reminder (the old every-minute job
    -- also sent a 14:05:30 reminder at 14:06).
    nxt := date_trunc('minute', nxt)
           + case when nxt > date_trunc('minute', nxt) then interval '1 minute' else interval '0' end;
    if nxt <= this_min + interval '1 minute' then
      -- Due now, overdue (retry, or past the cutoff and waiting to be retired),
      -- or due at the very next minute: run every minute.
      want := '* * * * *';
    else
      local_ts := nxt at time zone tz;
      want := format('%s %s %s %s *',
                     extract(minute from local_ts)::int, extract(hour  from local_ts)::int,
                     extract(day    from local_ts)::int, extract(month from local_ts)::int);
    end if;
    want_on := true;
  end if;

  if j.schedule is distinct from want or j.active is distinct from want_on then
    perform cron.alter_job(j.jobid, schedule := want, active := want_on);
    return 'changed';
  end if;
  return 'ok';
end $$;
revoke all on function bloom_sync_reminder_schedule() from public, anon, authenticated;
grant execute on function bloom_sync_reminder_schedule() to service_role;


-- ── 2 · follow every change to the queue ───────────────────────────────────
create or replace function bloom_scheduled_pushes_changed()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  perform bloom_sync_reminder_schedule();
  return null;
end $$;
revoke all on function bloom_scheduled_pushes_changed() from public, anon, authenticated;

drop trigger if exists bloom_reschedule_reminders on scheduled_pushes;
create trigger bloom_reschedule_reminders
  after insert or update or delete on scheduled_pushes
  for each statement execute function bloom_scheduled_pushes_changed();


-- ── 3 · what the job runs ──────────────────────────────────────────────────
-- p_call is the job's original net.http_post(...) statement.
create or replace function bloom_reminder_tick(p_call text)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if exists (select 1 from scheduled_pushes
             where sent = false and kind <> 'arrive' and at <= now()) then
    execute p_call;
    -- Keep waking every minute until the run claims what's due; the claim
    -- (or a hand-back after a failed push) re-syncs the schedule through the
    -- trigger. If the call itself fails, this is the retry.
    perform pg_advisory_xact_lock(hashtext('bloom-send-reminders'));
    perform cron.alter_job(jobid, schedule := '* * * * *', active := true)
      from cron.job
      where jobname = 'bloom-send-reminders' and (schedule <> '* * * * *' or not active);
  else
    perform bloom_sync_reminder_schedule();
  end if;
end $$;
revoke all on function bloom_reminder_tick(text) from public, anon, authenticated;

-- Wrap the existing job's command (once): it keeps its own URL and key.
do $$
declare j record; call text;
begin
  for j in select jobid, command from cron.job where jobname = 'bloom-send-reminders' loop
    if j.command not like '%bloom_reminder_tick%' then
      call := regexp_replace(btrim(j.command, E' \t\r\n'), ';\s*$', '');
      perform cron.alter_job(j.jobid, command := format('select bloom_reminder_tick(%L)', call));
    end if;
  end loop;
end $$;

-- Point it at the next reminder now.
select bloom_sync_reminder_schedule();


-- ── 4 · health check that knows the job sleeps ─────────────────────────────
-- Replaces reminder_health() from supabase_reminder_health_v2.sql.
create or replace function reminder_health()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  sched  text;
  result jsonb;
begin
  -- Repair the schedule if it has drifted (writes nothing when it's right).
  -- Wrapped so a read-only (disk-full) database still gets its health report.
  begin
    sched := bloom_sync_reminder_schedule();
  exception when others then
    sched := 'error: ' || left(sqlerrm, 200);
  end;

  with calls as (
    select status_code, content
    from net._http_response
    where created > now() - interval '30 minutes'
  )
  select jsonb_build_object(
    'checked_at',    now(),
    'job_exists',    exists (select 1 from cron.job where jobname = 'bloom-send-reminders'),
    'job_active',    coalesce((select bool_and(active) from cron.job where jobname = 'bloom-send-reminders'), false),
    'job_schedule',  (select schedule from cron.job where jobname = 'bloom-send-reminders' limit 1),
    'schedule',      sched,
    -- The job is meant to be paused only when nothing is queued.
    'cron_active',   exists (select 1 from cron.job where jobname = 'bloom-send-reminders')
                     and (coalesce((select bool_and(active) from cron.job where jobname = 'bloom-send-reminders'), false)
                          or not exists (select 1 from scheduled_pushes where sent = false and kind <> 'arrive')),
    'pending',       (select count(*) from scheduled_pushes where sent = false and kind <> 'arrive'),
    'next_due',      (select min(at) from scheduled_pushes where sent = false and kind <> 'arrive'),
    -- Time reminders that came due in the window (1 to 30 minutes ago), sent or
    -- not: if there were some and the sender was never called, it's an outage.
    'due_recent',    (select count(*) from scheduled_pushes
                       where kind <> 'arrive'
                         and at between now() - interval '30 minutes' and now() - interval '1 minute'),
    'runs',          (select count(*) from calls),
    'ok_runs',       (select count(*) from calls where status_code = 200),
    'error_runs',    (select count(*) from calls where status_code is distinct from 200),
    'last_error',    (select left(content, 300) from calls where status_code >= 400 limit 1),
    'sent',          (select coalesce(sum((content::jsonb ->> 'sent')::int), 0) from calls
                       where status_code = 200 and content like '{%'),
    'failed_pushes', (select coalesce(sum((content::jsonb ->> 'failed')::int), 0) from calls
                       where status_code = 200 and content like '{%'),
    'stuck',         (select count(*) from scheduled_pushes
                       where sent = false and kind <> 'arrive'
                         and at < now() - interval '3 minutes'),
    'read_only',     current_setting('default_transaction_read_only') = 'on' or pg_is_in_recovery(),
    'devices',       (select count(*) from push_subscriptions)
  ) into result;
  return result;
end $$;
revoke all on function reminder_health() from public, anon, authenticated;
grant execute on function reminder_health() to service_role;


-- ── 5 · nightly trim also drops runs with no end time ──────────────────────
do $$
declare j record;
begin
  for j in select jobid from cron.job where jobname = 'bloom-cleanup-cron-history' loop
    perform cron.alter_job(j.jobid, command :=
      $c$delete from cron.job_run_details where coalesce(end_time, start_time) < now() - interval '7 days'$c$);
  end loop;
end $$;

notify pgrst, 'reload schema';
