import { openDB, type IDBPDatabase } from 'idb';
import type { Rec } from './types';

// One local database per signed-in user, so two accounts on one phone never mix.
let dbp: Promise<IDBPDatabase> | null = null;
let dbUser = '';

export function openUserDb(userId: string) {
  if (dbp && dbUser === userId) return dbp;
  dbUser = userId;
  dbp = openDB('gymbro-' + userId, 1, {
    upgrade(db) {
      db.createObjectStore('records', { keyPath: 'id' });
      db.createObjectStore('meta');
    },
  });
  return dbp;
}

function db() {
  if (!dbp) throw new Error('Database not open');
  return dbp;
}

export async function allRecords(): Promise<Rec[]> {
  return (await db()).getAll('records');
}

export async function putRecords(recs: Rec[]) {
  const tx = (await db()).transaction('records', 'readwrite');
  await Promise.all(recs.map((r) => tx.store.put(r)));
  await tx.done;
}

export async function getMeta<T>(key: string): Promise<T | undefined> {
  return (await db()).get('meta', key);
}

export async function setMeta(key: string, value: unknown) {
  await (await db()).put('meta', value, key);
}

export async function clearUserDb() {
  const d = await db();
  await d.clear('records');
  await d.clear('meta');
}
