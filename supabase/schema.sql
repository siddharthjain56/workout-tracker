-- Workout Tracker: cloud sync table for Supabase (free tier).
-- Run once in Supabase → SQL Editor → New query → paste → Run.

create table if not exists public.records (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  tbl text not null,              -- exercises | templates | dayPlans | sessions | sets | remarks
  id text not null,
  data jsonb not null,            -- the full record as stored on the device
  updated_at bigint not null,     -- device time (ms) of the last edit; newest wins
  server_updated_at timestamptz not null default now(),  -- pull cursor
  primary key (user_id, tbl, id)
);

create index if not exists records_pull_idx on public.records (user_id, server_updated_at);

-- Newest edit wins: ignore an incoming write that is older than what is stored.
create or replace function public.records_lww()
returns trigger language plpgsql as $$
begin
  if tg_op = 'UPDATE' and new.updated_at < old.updated_at then
    new.data := old.data;
    new.updated_at := old.updated_at;
  end if;
  new.server_updated_at := now();
  return new;
end $$;

drop trigger if exists records_lww on public.records;
create trigger records_lww before insert or update on public.records
for each row execute function public.records_lww();

-- Row Level Security: each user can only see and change their own rows.
alter table public.records enable row level security;

drop policy if exists "own rows" on public.records;
create policy "own rows" on public.records
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
