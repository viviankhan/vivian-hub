-- DUET doorbell: when Vivian writes in the chat to Claude (or to both), start Claude's
-- chat-reply routine straight away instead of waiting for its hourly run.
--
-- How it fits together:
--   1. A new message from Vivian, and a check every minute, call duet_doorbell_ring().
--   2. ring() looks for her messages that Claude hasn't answered or been called about yet. If
--      there are any and Claude wasn't called in the last 2 minutes, it pings the duet-doorbell
--      edge function (pg_net, no secrets in the request).
--   3. The edge function calls duet_doorbell_claim(), which re-checks under a lock and writes one
--      duet_wakes row for the whole batch, then fires the routine with the routine's own token.
--      The token is only ever a secret of that function (DUET_ROUTINE_TOKEN); it is not here.
--   4. When Claude posts a reply to one of those messages, the wake is stamped answered_at, so
--      the chat can say "Claude is answering now" until the answer is there.
--
-- Limits: one call per 2 minutes and at most 20 an hour (Anthropic allows 30 an hour for a
-- routine, shared with Run now). Only messages from the last 6 hours count, and a message
-- already covered by a call in the last 20 minutes isn't called about again.

alter table public.duet_control add column if not exists doorbell_state text;
alter table public.duet_control add column if not exists doorbell_note_at timestamptz;

create table if not exists public.duet_wakes (
  id bigserial primary key,
  owner_id uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  message_ids text[] not null,
  status text not null default 'claimed' check (status in ('claimed', 'fired', 'failed')),
  http_status int,
  session_url text,
  error text,
  fired_at timestamptz,
  answered_at timestamptz
);
create index if not exists duet_wakes_recent on public.duet_wakes(owner_id, created_at desc);

alter table public.duet_wakes enable row level security;
drop policy if exists duet_owner_read on public.duet_wakes;
create policy duet_owner_read on public.duet_wakes for select to authenticated
  using (owner_id = auth.uid() and public.duet_is_owner());

-- Vivian's messages that still wait for a first call to Claude.
create or replace function public.duet_doorbell_pending(o uuid) returns text[]
language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(m.id order by m.created_at), '{}')
  from public.duet_messages m
  where m.owner_id = o and m.sender = 'vivian' and m.recipient in ('all', 'claude-exec')
    and m.status = 'new' and m.created_at > now() - interval '6 hours'
    and not exists (select 1 from public.duet_messages r
                    where r.owner_id = o and r.sender = 'claude-exec' and r.reply_to = m.id)
    and not exists (select 1 from public.duet_wakes w
                    where w.owner_id = o and w.status in ('claimed', 'fired')
                      and w.created_at > now() - interval '20 minutes' and m.id = any(w.message_ids))
$$;

-- True when another call is allowed now.
create or replace function public.duet_doorbell_open(o uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select not exists (select 1 from public.duet_wakes w where w.owner_id = o
                       and w.status in ('claimed', 'fired') and w.created_at > now() - interval '2 minutes')
     and (select count(*) from public.duet_wakes w where w.owner_id = o
            and w.status in ('claimed', 'fired') and w.created_at > now() - interval '1 hour') < 20
     -- After "no token yet" or a refused token, try again only every 10 minutes.
     and not exists (select 1 from public.duet_control c where c.owner_id = o
                       and c.doorbell_state in ('no_token', 'bad_token')
                       and c.doorbell_note_at > now() - interval '10 minutes')
$$;

create or replace function public.duet_doorbell_ring(o uuid default null) returns boolean
language plpgsql security definer set search_path = public as $$
declare who uuid := coalesce(o, public.duet_owner_id()); anon text;
begin
  if who is null or cardinality(public.duet_doorbell_pending(who)) = 0 or not public.duet_doorbell_open(who) then
    return false;
  end if;
  -- The project's public anon key (the same one the app ships), kept in the vault as
  -- 'duet_anon_key'. The functions gateway turns away a call with no key at all.
  select decrypted_secret into anon from vault.decrypted_secrets where name = 'duet_anon_key';
  perform net.http_post(
    url := 'https://fdvfpbhrojniiqqdnoii.supabase.co/functions/v1/duet-doorbell',
    body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || anon, 'apikey', anon),
    timeout_milliseconds := 20000);
  return true;
end $$;

-- Called by the edge function only. Takes the whole waiting batch as one call, or nothing.
create or replace function public.duet_doorbell_claim() returns json
language plpgsql security definer set search_path = public as $$
declare who uuid := public.duet_owner_id(); ids text[]; w public.duet_wakes;
begin
  perform pg_advisory_xact_lock(hashtext('duet_doorbell'));
  ids := public.duet_doorbell_pending(who);
  if cardinality(ids) = 0 or not public.duet_doorbell_open(who) then return null; end if;
  insert into public.duet_wakes(owner_id, message_ids) values (who, ids) returning * into w;
  return json_build_object('id', w.id, 'message_ids', w.message_ids);
end $$;

create or replace function public.duet_doorbell_finish(p_id bigint, p_status text, p_http int, p_url text, p_error text)
returns void language sql security definer set search_path = public as $$
  update public.duet_wakes set status = p_status, http_status = p_http, session_url = p_url,
    error = left(p_error, 500), fired_at = case when p_status = 'fired' then now() end
  where id = p_id;
$$;

create or replace function public.duet_doorbell_note(p_state text) returns void
language sql security definer set search_path = public as $$
  update public.duet_control set doorbell_state = p_state, doorbell_note_at = now()
  where owner_id = public.duet_owner_id();
$$;

revoke all on function public.duet_doorbell_pending(uuid), public.duet_doorbell_open(uuid),
  public.duet_doorbell_ring(uuid), public.duet_doorbell_claim(),
  public.duet_doorbell_finish(bigint, text, int, text, text), public.duet_doorbell_note(text)
  from public, anon, authenticated;
grant execute on function public.duet_doorbell_claim(), public.duet_doorbell_finish(bigint, text, int, text, text),
  public.duet_doorbell_note(text) to service_role;

-- Ring when Vivian's message is stored; stamp the wake when Claude's reply is stored.
create or replace function public.duet_doorbell_on_message() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.sender = 'vivian' and new.recipient in ('all', 'claude-exec') and new.status = 'new' then
    perform public.duet_doorbell_ring(new.owner_id);
  elsif new.sender = 'claude-exec' and new.reply_to is not null then
    update public.duet_wakes set answered_at = coalesce(answered_at, new.created_at)
      where owner_id = new.owner_id and new.reply_to = any(message_ids);
  end if;
  return null;
end $$;
drop trigger if exists duet_doorbell_on_message on public.duet_messages;
create trigger duet_doorbell_on_message after insert on public.duet_messages
  for each row execute function public.duet_doorbell_on_message();

-- The every-minute check catches a message that arrived during the 2-minute wait.
select cron.unschedule('duet-doorbell') where exists (select 1 from cron.job where jobname = 'duet-doorbell');
select cron.schedule('duet-doorbell', '* * * * *', 'select public.duet_doorbell_ring()');

-- The chat follows the call live.
do $$ begin
  alter publication supabase_realtime add table public.duet_wakes;
exception when duplicate_object then null; end $$;
