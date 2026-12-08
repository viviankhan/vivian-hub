-- supabase_phone_state.sql
-- ─────────────────────────────────────────────────────────────
-- The last battery level and charging state the location app reported, so the
-- place-hook function can tell when the phone was plugged in, unplugged, or
-- draining fast (in use) from two reports in a row. One row per person.
-- Only the function (service role) reads or writes it: no policies.
--
-- Run once in Supabase → SQL Editor. Safe to re-run.
-- ─────────────────────────────────────────────────────────────
create table if not exists phone_state (
  user_id uuid primary key references auth.users (id) on delete cascade,
  batt    smallint,
  bs      smallint,
  at      timestamptz not null
);
alter table phone_state enable row level security;
