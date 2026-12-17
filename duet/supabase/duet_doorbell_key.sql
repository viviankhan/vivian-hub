-- DUET doorbell, part 2: where the routine key lives, and which routine it rings.
--
-- The key: Vivian makes it on the routine's page (claude.ai/code/routines, the routine's API
-- trigger, Generate token) and pastes it into DUET's Settings. The app hands it to
-- duet_set_doorbell_key(), which keeps it encrypted in the database vault as
-- 'duet_routine_token'. Nothing ever reads it back to the app; only the duet-doorbell edge
-- function can fetch it (duet_doorbell_key(), service role only). It is never in this repo.
--
-- The routine: duet_control.doorbell_routine holds the id (trig_...) of the routine that has
-- no schedule and is only rung. It is not a secret.
--
-- Her messages to ChatGPT alone ring too: the run that starts emails her ChatGPT Dot the
-- message ids, so ChatGPT starts without waiting for its own schedule. Each such message rings
-- once.

alter table public.duet_control add column if not exists doorbell_routine text;

-- Called from DUET's Settings by Vivian. Stores the key; never returns it.
create or replace function public.duet_set_doorbell_key(p_token text) returns void
language plpgsql security definer set search_path = public, vault as $$
declare t text := btrim(coalesce(p_token, '')); sid uuid;
begin
  if not public.duet_is_owner() then raise exception 'not allowed'; end if;
  if length(t) < 20 or t ~ '\s' then raise exception 'That does not look like a routine key.'; end if;
  select id into sid from vault.secrets where name = 'duet_routine_token';
  if sid is null then
    perform vault.create_secret(t, 'duet_routine_token', 'DUET doorbell: key for the routine that answers the chat');
  else
    perform vault.update_secret(sid, t, 'duet_routine_token', 'DUET doorbell: key for the routine that answers the chat');
  end if;
  -- A new key ends the 10-minute wait after "no key" or "key refused".
  update public.duet_control set doorbell_state = 'saved', doorbell_note_at = now()
    where owner_id = public.duet_owner_id();
end $$;
revoke all on function public.duet_set_doorbell_key(text) from public, anon;
grant execute on function public.duet_set_doorbell_key(text) to authenticated;

-- For the edge function only.
create or replace function public.duet_doorbell_key() returns json
language sql stable security definer set search_path = public, vault as $$
  select json_build_object(
    'token', (select decrypted_secret from vault.decrypted_secrets where name = 'duet_routine_token'),
    'routine', (select doorbell_routine from public.duet_control where owner_id = public.duet_owner_id()))
$$;
revoke all on function public.duet_doorbell_key() from public, anon, authenticated;
grant execute on function public.duet_doorbell_key() to service_role;

-- Her messages that still wait for a first call: to Claude or both as before, and to ChatGPT
-- alone once (a ChatGPT-only message is never answered by Claude, so it must not ring again).
create or replace function public.duet_doorbell_pending(o uuid) returns text[]
language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(m.id order by m.created_at), '{}')
  from public.duet_messages m
  where m.owner_id = o and m.sender = 'vivian' and m.status = 'new'
    and m.created_at > now() - interval '6 hours'
    and (
      (m.recipient in ('all', 'claude-exec')
        and not exists (select 1 from public.duet_messages r
                        where r.owner_id = o and r.sender = 'claude-exec' and r.reply_to = m.id)
        and not exists (select 1 from public.duet_wakes w
                        where w.owner_id = o and w.status in ('claimed', 'fired')
                          and w.created_at > now() - interval '20 minutes' and m.id = any(w.message_ids)))
      or
      (m.recipient = 'chatgpt-exec'
        and not exists (select 1 from public.duet_wakes w
                        where w.owner_id = o and w.status in ('claimed', 'fired') and m.id = any(w.message_ids))))
$$;

create or replace function public.duet_doorbell_on_message() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.sender = 'vivian' and new.recipient in ('all', 'claude-exec', 'chatgpt-exec') and new.status = 'new' then
    perform public.duet_doorbell_ring(new.owner_id);
  elsif new.sender = 'claude-exec' and new.reply_to is not null then
    update public.duet_wakes set answered_at = coalesce(answered_at, new.created_at)
      where owner_id = new.owner_id and new.reply_to = any(message_ids);
  end if;
  return null;
end $$;
