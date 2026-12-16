-- Gym Bro: run once in Supabase → SQL Editor
create table if not exists public.gb_records (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  id text not null,
  kind text not null,
  data jsonb not null default '{}'::jsonb,
  deleted boolean not null default false,
  updated_at timestamptz not null default now(),
  synced_at timestamptz not null default clock_timestamp(),
  primary key (user_id, id)
);
create index if not exists gb_records_sync_idx on public.gb_records (user_id, synced_at);
alter table public.gb_records enable row level security;
drop policy if exists "Users manage their own records" on public.gb_records;
create policy "Users manage their own records" on public.gb_records
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create or replace function public.gb_touch() returns trigger language plpgsql as $$
begin new.synced_at := clock_timestamp(); return new; end $$;
drop trigger if exists gb_touch on public.gb_records;
create trigger gb_touch before insert or update on public.gb_records
  for each row execute function public.gb_touch();
