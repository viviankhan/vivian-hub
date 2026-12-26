-- Where Bloom's AI is and the key to it. One row, read only by the server
-- functions. Safe to run again. Fill in `url` with the Worker's address.
create table if not exists public.ai_door (
  only_row boolean primary key default true check (only_row),
  url text not null default '',
  key text not null default encode(extensions.gen_random_bytes(32), 'hex')
);
alter table public.ai_door enable row level security;
revoke all on public.ai_door from public, anon, authenticated;
grant select on public.ai_door to service_role;
insert into public.ai_door default values on conflict do nothing;

-- The KEY_HASH for cloudflare/bloom-ai.js. The key itself never needs to be seen.
select encode(extensions.digest(key, 'sha256'), 'hex') as key_hash from public.ai_door;
