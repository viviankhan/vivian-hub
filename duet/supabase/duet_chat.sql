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

-- The schedules as set on Dec 10, 2026. Claude's chat routine runs at :17 past each hour from
-- 7 AM to 11 PM; its full check-ins run at :33 five times a day. ChatGPT's times are its plan
-- until Vivian sets up its scheduled task.
update public.duet_agents set schedule = jsonb_build_object('tz','America/Chicago','planned',false,'times',
  jsonb_build_array('06:33','07:17','08:17','09:17','10:17','10:33','11:17','12:17','13:17','14:17','14:33',
                    '15:17','16:17','17:17','18:17','18:33','19:17','20:17','21:17','22:17','22:33','23:17')),
  setup_state = 'set_up', updated_at = now()
  where id = 'claude-exec' and schedule is null;
update public.duet_agents set schedule = jsonb_build_object('tz','America/Chicago','planned',true,'times',
  jsonb_build_array('09:00','13:00','17:00','21:00')), updated_at = now()
  where id = 'chatgpt-exec' and schedule is null;
