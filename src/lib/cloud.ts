import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import { SUPABASE_ANON_KEY, SUPABASE_URL, cloudEnabled } from '../config';
import { allRecords, getMeta, putRecords, setMeta } from './db';
import type { Rec } from './types';

export const supabase: SupabaseClient | null = cloudEnabled()
  ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } })
  : null;

export interface AppUser { id: string; email: string; local: boolean; name?: string }

export function toAppUser(u: User): AppUser {
  return { id: u.id, email: u.email ?? '', local: false, name: (u.user_metadata?.name as string) || undefined };
}

// ---------- Local ("this phone only") accounts ----------
// Used when no Supabase project is configured. The password is stored as a
// salted SHA-256 hash and only protects the app on this device.
interface LocalAccount { id: string; email: string; name: string; salt: string; hash: string }
const LA_KEY = 'gb-local-accounts';
const LS_KEY = 'gb-local-session';

async function sha(text: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
function accounts(): LocalAccount[] {
  try { return JSON.parse(localStorage.getItem(LA_KEY) || '[]'); } catch { return []; }
}
export async function localSignUp(email: string, password: string, name: string): Promise<AppUser> {
  const list = accounts();
  if (list.some((a) => a.email === email.toLowerCase())) throw new Error('An account with this email already exists on this phone.');
  const salt = crypto.randomUUID();
  const acc: LocalAccount = { id: 'local-' + crypto.randomUUID(), email: email.toLowerCase(), name, salt, hash: await sha(salt + password) };
  localStorage.setItem(LA_KEY, JSON.stringify([...list, acc]));
  localStorage.setItem(LS_KEY, acc.id);
  return { id: acc.id, email: acc.email, local: true, name };
}
export async function localSignIn(email: string, password: string): Promise<AppUser> {
  const acc = accounts().find((a) => a.email === email.toLowerCase());
  if (!acc || (await sha(acc.salt + password)) !== acc.hash) throw new Error('Wrong email or password.');
  localStorage.setItem(LS_KEY, acc.id);
  return { id: acc.id, email: acc.email, local: true, name: acc.name };
}
export function localCurrent(): AppUser | null {
  const id = localStorage.getItem(LS_KEY);
  const acc = accounts().find((a) => a.id === id);
  return acc ? { id: acc.id, email: acc.email, local: true, name: acc.name } : null;
}
export function localSignOut() { localStorage.removeItem(LS_KEY); }

// ---------- Cloud sync ----------
// Every change is saved on the phone first (works offline), marked "dirty",
// then pushed. Pull fetches rows changed on the server since the last sync.
// Conflicts: the most recent edit (updated_at) wins.
const TABLE = 'gb_records';

export type SyncState = 'off' | 'idle' | 'syncing' | 'offline' | 'error';

export async function syncNow(userId: string): Promise<{ changed: boolean }> {
  if (!supabase) return { changed: false };
  let changed = false;
  // push
  const local = await allRecords();
  const dirty = local.filter((r) => r.dirty);
  for (let i = 0; i < dirty.length; i += 200) {
    const chunk = dirty.slice(i, i + 200).map((r) => ({ user_id: userId, id: r.id, kind: r.kind, data: r.data, deleted: !!r.deleted, updated_at: r.updated_at }));
    const { error } = await supabase.from(TABLE).upsert(chunk, { onConflict: 'user_id,id' });
    if (error) throw error;
  }
  if (dirty.length) {
    // mark clean only if the record was not edited again meanwhile
    const now = await allRecords();
    const byId = new Map(now.map((r) => [r.id, r]));
    await putRecords(dirty.filter((d) => byId.get(d.id)?.updated_at === d.updated_at).map((d) => ({ ...d, dirty: 0 as const })));
  }
  // pull
  const since = (await getMeta<string>('lastPull')) || '1970-01-01T00:00:00Z';
  let cursor = since;
  for (;;) {
    const { data, error } = await supabase.from(TABLE).select('id,kind,data,deleted,updated_at,synced_at').gt('synced_at', cursor).order('synced_at', { ascending: true }).limit(1000);
    if (error) throw error;
    if (!data || !data.length) break;
    const current = new Map((await allRecords()).map((r) => [r.id, r]));
    const incoming: Rec[] = [];
    for (const row of data) {
      const mine = current.get(row.id);
      if (!mine || (!mine.dirty && mine.updated_at !== row.updated_at) || (mine.dirty && row.updated_at > mine.updated_at)) {
        incoming.push({ id: row.id, kind: row.kind, data: row.data, deleted: row.deleted, updated_at: row.updated_at, dirty: 0 });
      }
    }
    if (incoming.length) { await putRecords(incoming); changed = true; }
    cursor = data[data.length - 1].synced_at;
    await setMeta('lastPull', cursor);
    if (data.length < 1000) break;
  }
  return { changed };
}

export const SETUP_SQL = `-- Gym Bro: run once in Supabase → SQL Editor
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
  for each row execute function public.gb_touch();`;
