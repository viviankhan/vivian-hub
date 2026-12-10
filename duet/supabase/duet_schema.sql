-- DUET: tables for Vivian's AI command center.
-- Every table is private to the one DUET owner (row-level security). The owner is
-- whichever signed-in account first calls duet_claim(); nobody else can read or write.
-- Agents (Executive Claude's scheduled check-ins) write through the duet_agent_* functions,
-- which only the database's own service roles can call, never the public app key.

create table if not exists public.duet_members (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'owner',
  created_at timestamptz not null default now()
);

create or replace function public.duet_is_owner() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.duet_members where user_id = auth.uid())
$$;

-- The first signed-in account to open DUET becomes its owner. After that, no one else can.
create or replace function public.duet_claim() returns text
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return 'signed_out'; end if;
  if exists (select 1 from public.duet_members where user_id = auth.uid()) then return 'owner'; end if;
  if exists (select 1 from public.duet_members) then return 'not_owner'; end if;
  insert into public.duet_members(user_id) values (auth.uid());
  insert into public.duet_control(owner_id) values (auth.uid()) on conflict do nothing;
  return 'claimed';
end $$;

create or replace function public.duet_owner_id() returns uuid
language sql stable security definer set search_path = public as $$
  select user_id from public.duet_members where role = 'owner' order by created_at limit 1
$$;

create table if not exists public.duet_control (
  owner_id uuid primary key default auth.uid(),
  paused boolean not null default false,
  paused_at timestamptz,
  pause_reason text,
  last_seen_at timestamptz,
  updated_at timestamptz not null default now()
);

create table if not exists public.duet_projects (
  id text primary key,                         -- slug, e.g. 'bloom'
  owner_id uuid not null default auth.uid(),
  name text not null,
  objective text,
  current_state text,
  status text not null default 'unverified'
    check (status in ('active','queued','completed','blocked','paused','unverified')),
  chatgpt_manager text,
  claude_engineer text,
  sources jsonb not null default '[]',         -- [{kind,label,ref,url,seen_at}]
  completed jsonb not null default '[]',
  outstanding jsonb not null default '[]',
  problems jsonb not null default '[]',
  decisions jsonb not null default '[]',
  next_actions jsonb not null default '[]',
  evidence text,                               -- where the state above was read from
  verified_at timestamptz,
  sort int not null default 100,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.duet_agents (
  id text primary key,                         -- 'claude-exec', 'chatgpt-mgr:bloom', ...
  owner_id uuid not null default auth.uid(),
  platform text not null check (platform in ('claude','chatgpt','gemini')),
  role text not null,
  project_id text references public.duet_projects(id) on delete set null,
  expected_every_minutes int,                  -- how often it should check in
  last_checkin_at timestamptz,
  last_checkin_ok boolean,
  last_summary text,
  setup_state text not null default 'not_set_up'
    check (setup_state in ('not_set_up','set_up','unverified','disconnected')),
  notes text,
  updated_at timestamptz not null default now()
);

create table if not exists public.duet_messages (
  id text primary key,                         -- sender-made id; a repeat id is a duplicate
  owner_id uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  sender text not null,
  recipient text not null,
  project_id text,
  assignment_id text,
  priority text not null default 'normal' check (priority in ('urgent','high','normal','low')),
  reply_to text,
  hop int not null default 0,
  subject text,
  body text not null,
  status text not null default 'new' check (status in ('new','delivered','done','failed','held')),
  channel text not null default 'app' check (channel in ('app','mailbox','direct')),
  mirrored_at timestamptz,                     -- when Claude copied it to/from the Drive mailbox
  handled_by text,
  handled_at timestamptz,
  attempts int not null default 0,
  notes text
);
create index if not exists duet_messages_recent on public.duet_messages(owner_id, created_at desc);

create table if not exists public.duet_assignments (
  id text primary key,                         -- 'A-bloom-001'
  owner_id uuid not null default auth.uid(),
  project_id text references public.duet_projects(id) on delete cascade,
  title text not null,
  detail text,
  assignee text,
  assigned_by text,
  status text not null default 'queued'
    check (status in ('active','queued','completed','blocked','paused','unverified')),
  evidence text,                               -- link or record that shows the status is true
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.duet_items (       -- deliverables, files/links, bugs, media
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid(),
  project_id text references public.duet_projects(id) on delete cascade,
  kind text not null check (kind in ('deliverable','link','bug','media_request','media_asset')),
  title text not null,
  detail text,
  url text,
  status text not null default 'open',
  created_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.duet_decisions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid(),
  project_id text,
  question text not null,
  context text,
  options jsonb not null default '[]',
  claude_view text,
  chatgpt_view text,
  status text not null default 'pending' check (status in ('pending','approved','declined','answered','withdrawn')),
  answer text,
  asked_by text,
  answered_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.duet_briefings (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid(),
  author text not null,
  body text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.duet_checkins (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid(),
  agent_id text not null,
  started_at timestamptz,
  finished_at timestamptz not null default now(),
  ok boolean not null,
  summary text,
  source text                                  -- 'supabase' or 'mailbox:<message id>'
);

create table if not exists public.duet_events (
  id bigserial primary key,
  owner_id uuid not null default auth.uid(),
  project_id text,
  actor text not null,
  kind text not null,
  summary text not null,
  url text,
  created_at timestamptz not null default now()
);
create index if not exists duet_events_recent on public.duet_events(owner_id, created_at desc);

-- Row-level security: only the owner, only their rows.
do $$
declare t text;
begin
  foreach t in array array['duet_control','duet_projects','duet_agents','duet_messages','duet_assignments',
                           'duet_items','duet_decisions','duet_briefings','duet_checkins','duet_events'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists duet_owner_all on public.%I', t);
    execute format('create policy duet_owner_all on public.%I for all to authenticated
                    using (owner_id = auth.uid() and public.duet_is_owner())
                    with check (owner_id = auth.uid() and public.duet_is_owner())', t);
  end loop;
end $$;
alter table public.duet_members enable row level security;
drop policy if exists duet_members_self on public.duet_members;
create policy duet_members_self on public.duet_members for select to authenticated using (user_id = auth.uid());

revoke all on function public.duet_claim() from public, anon;
grant execute on function public.duet_claim() to authenticated;

-- Loop guard and stamping on every new message, whoever writes it.
create or replace function public.duet_message_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare recent int; paused boolean;
begin
  if new.hop >= 6 and new.recipient <> 'vivian' then
    new.status := 'held'; new.notes := coalesce(new.notes,'') || ' [held: 6 or more replies without Vivian]';
  end if;
  if new.sender <> 'vivian' then
    select count(*) into recent from public.duet_messages
      where owner_id = new.owner_id and sender = new.sender and created_at > now() - interval '1 hour';
    if recent >= 30 then
      new.status := 'held'; new.notes := coalesce(new.notes,'') || ' [held: sender wrote 30 messages in an hour]';
    end if;
    select c.paused into paused from public.duet_control c where c.owner_id = new.owner_id;
    if coalesce(paused,false) and new.recipient <> 'vivian' then
      new.status := 'held'; new.notes := coalesce(new.notes,'') || ' [held: DUET is paused]';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists duet_message_guard on public.duet_messages;
create trigger duet_message_guard before insert on public.duet_messages
  for each row execute function public.duet_message_guard();

-- Log each message in the activity list once it is really stored. This runs after the insert,
-- so a repeated id that was skipped leaves no trace.
create or replace function public.duet_message_logged() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.duet_events(owner_id, project_id, actor, kind, summary)
    values (new.owner_id, new.project_id, new.sender, case when new.status = 'held' then 'held' else 'message' end,
            new.sender || ' → ' || new.recipient || ': ' || coalesce(new.subject, left(new.body, 80))
            || case when new.status = 'held' then ' (held)' else '' end);
  return null;
end $$;
drop trigger if exists duet_message_logged on public.duet_messages;
create trigger duet_message_logged after insert on public.duet_messages
  for each row execute function public.duet_message_logged();

-- ── Agent-side functions (called by Executive Claude through the database's admin connection) ──
-- Post a message. A repeated id is ignored, so a retry can never make a duplicate.
create or replace function public.duet_agent_post(
  p_id text, p_sender text, p_recipient text, p_body text,
  p_subject text default null, p_project text default null, p_assignment text default null,
  p_priority text default 'normal', p_reply_to text default null, p_hop int default 0,
  p_channel text default 'direct', p_created_at timestamptz default now(), p_status text default 'new'
) returns text language plpgsql security definer set search_path = public as $$
declare o uuid := public.duet_owner_id();
begin
  if o is null then raise exception 'DUET has no owner yet'; end if;
  insert into public.duet_messages(id, owner_id, created_at, sender, recipient, project_id, assignment_id,
      priority, reply_to, hop, subject, body, channel, status, mirrored_at)
    values (p_id, o, p_created_at, p_sender, p_recipient, p_project, p_assignment, p_priority,
      p_reply_to, p_hop, p_subject, p_body, p_channel, p_status,
      case when p_channel = 'mailbox' then now() end)
    on conflict (id) do nothing;
  return (select status from public.duet_messages where id = p_id);
end $$;

-- Record a finished check-in.
create or replace function public.duet_agent_checkin(p_agent text, p_ok boolean, p_summary text,
  p_started timestamptz default null, p_source text default 'supabase', p_finished timestamptz default now())
returns void language plpgsql security definer set search_path = public as $$
declare o uuid := public.duet_owner_id();
begin
  insert into public.duet_checkins(owner_id, agent_id, started_at, finished_at, ok, summary, source)
    values (o, p_agent, p_started, p_finished, p_ok, p_summary, p_source);
  update public.duet_agents set last_checkin_at = greatest(coalesce(last_checkin_at, p_finished), p_finished),
    last_checkin_ok = p_ok, last_summary = p_summary, updated_at = now()
    where id = p_agent and owner_id = o;
  insert into public.duet_events(owner_id, actor, kind, summary)
    values (o, p_agent, 'checkin', case when p_ok then 'Check-in finished' else 'Check-in failed' end
            || coalesce(': ' || left(p_summary, 120), ''));
end $$;

revoke all on function public.duet_agent_post(text,text,text,text,text,text,text,text,text,int,text,timestamptz,text) from public, anon, authenticated;
revoke all on function public.duet_agent_checkin(text,boolean,text,timestamptz,text,timestamptz) from public, anon, authenticated;
revoke all on function public.duet_owner_id() from public, anon, authenticated;
