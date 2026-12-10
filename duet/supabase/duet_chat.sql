-- DUET group chat: when each executive reads the chat, and live updates for new messages.
-- Only touches DUET's own tables. Safe to run again.

-- When each executive reads the chat: { "tz": "America/Chicago", "times": ["06:33", ...], "planned": false }.
alter table public.duet_agents add column if not exists schedule jsonb;

-- New messages reach an open DUET page straight away (row security still applies).
do $$ begin
  if not exists (select 1 from pg_publication_tables
                 where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'duet_messages') then
    alter publication supabase_realtime add table public.duet_messages;
  end if;
end $$;

-- The schedules as set on Dec 10, 2026. Claude's chat routine runs at :17 past every hour,
-- day and night; its full check-ins run at :33 five times a day. ChatGPT's times are its plan
-- until its own schedule is confirmed.
update public.duet_agents set schedule = jsonb_build_object('tz','America/Chicago','planned',false,'times',
  (select jsonb_agg(t order by t) from (
     select lpad(h::text, 2, '0') || ':17' t from generate_series(0, 23) h
     union all select unnest(array['06:33','10:33','14:33','18:33','22:33'])) x)),
  setup_state = 'set_up', updated_at = now()
  where id = 'claude-exec';
update public.duet_agents set schedule = jsonb_build_object('tz','America/Chicago','planned',true,'times',
  jsonb_build_array('09:00','13:00','17:00','21:00')), updated_at = now()
  where id = 'chatgpt-exec' and schedule is null;
