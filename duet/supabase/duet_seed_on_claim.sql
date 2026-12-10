-- DUET: when Vivian first claims DUET, create the starting records: the three executives
-- and DUET itself as the first project. Runs once, inside duet_claim().
create or replace function public.duet_seed(o uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into public.duet_projects(id, owner_id, name, objective, current_state, status,
      chatgpt_manager, claude_engineer, sources, next_actions, sort)
  values ('duet', o, 'DUET',
      'A phone app where Vivian sees and steers the work Executive ChatGPT and Executive Claude do together.',
      'App, database and shared Drive mailbox built by Claude. ChatGPT side waiting on setup.',
      'active', 'chatgpt-mgr:duet', 'claude-eng:duet',
      '[{"kind":"repo","label":"vivian-hub/duet","url":"https://github.com/viviankhan/vivian-hub/tree/main/duet"}]',
      '["Vivian sets up Executive ChatGPT from the setup steps","First ChatGPT to Claude message through the mailbox"]', 0)
  on conflict (id) do nothing;

  insert into public.duet_agents(id, owner_id, platform, role, project_id, expected_every_minutes, setup_state, notes) values
    ('claude-exec',  o, 'claude',  'Executive Claude: engineering, building, infrastructure, testing', null, 240, 'not_set_up', 'Runs as a Claude scheduled routine.'),
    ('chatgpt-exec', o, 'chatgpt', 'Executive ChatGPT: vision, strategy, architecture, review, system bugs', null, 240, 'not_set_up', 'Runs as a ChatGPT scheduled task or dot that reads the DUET Mailbox in Drive.'),
    ('gemini',       o, 'gemini',  'Media only: images and video on request', null, null, 'not_set_up', 'No automatic connection. Media requests wait in the Media list for Vivian to run in Gemini.'),
    ('chatgpt-mgr:duet', o, 'chatgpt', 'Manager for DUET', 'duet', null, 'not_set_up', null),
    ('claude-eng:duet',  o, 'claude',  'Engineer for DUET', 'duet', null, 'set_up', 'Claude built the first version.')
  on conflict (id) do nothing;
end $$;
revoke all on function public.duet_seed(uuid) from public, anon, authenticated;

create or replace function public.duet_claim() returns text
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return 'signed_out'; end if;
  if exists (select 1 from public.duet_members where user_id = auth.uid()) then return 'owner'; end if;
  if exists (select 1 from public.duet_members) then return 'not_owner'; end if;
  insert into public.duet_members(user_id) values (auth.uid());
  insert into public.duet_control(owner_id) values (auth.uid()) on conflict do nothing;
  perform public.duet_seed(auth.uid());
  return 'claimed';
end $$;
revoke all on function public.duet_claim() from public, anon;
grant execute on function public.duet_claim() to authenticated;
