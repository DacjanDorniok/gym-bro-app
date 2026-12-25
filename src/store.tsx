import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { allRecords, openUserDb, putRecords, getMeta, setMeta } from './lib/db';
import { syncNow, supabase, type AppUser, type SyncState } from './lib/cloud';
import { seedExercises } from './data/seed';
import type { BodyWeight, Exercise, Kind, Measure, Plan, Profile, Rec, Session, SessionEntry } from './lib/types';
import { nowIso, uid } from './lib/util';

type Entity<T> = { id: string; data: T; updated_at: string };

export interface Store {
  user: AppUser;
  ready: boolean;
  exercises: Entity<Exercise>[];
  exMap: Map<string, Exercise>;
  plans: Entity<Plan>[];
  sessions: Entity<Session>[]; // finished, newest first
  active: Entity<Session> | null;
  weights: Entity<BodyWeight>[]; // newest first
  measures: Entity<Measure>[]; // newest first
  profile: Profile;
  sync: SyncState;
  lastSynced?: string;
  save: <T>(kind: Kind, id: string, data: T) => void;
  remove: (kind: Kind, id: string) => void;
  syncNow: () => Promise<void>;
  startSession: (o: { planId?: string; name: string; entries: SessionEntry[]; rest?: number; startAt?: number }) => string;
  updateActive: (fn: (s: Session) => Session) => void;
  finishActive: () => string | null;
  discardActive: () => void;
  toast: (msg: string) => void;
  toastMsg: string | null;
  replaceAll: (recs: Rec[]) => Promise<void>;
  allRecs: () => Rec[];
}

const Ctx = createContext<Store | null>(null);
export const useStore = () => { const s = useContext(Ctx); if (!s) throw new Error('no store'); return s; };

const DEFAULT_PROFILE: Profile = { name: '', weekGoal: 4, restDefault: 90, weightStep: 2.5 };

export function StoreProvider({ user, children }: { user: AppUser; children: ReactNode }) {
  const [recs, setRecs] = useState<Map<string, Rec>>(new Map());
  const [ready, setReady] = useState(false);
  const [sync, setSync] = useState<SyncState>(supabase && !user.local ? 'idle' : 'off');
  const [lastSynced, setLastSynced] = useState<string | undefined>();
  const [toastMsg, setToast] = useState<string | null>(null);
  const recsRef = useRef(recs);
  recsRef.current = recs;
  const syncTimer = useRef<number | undefined>(undefined);
  const syncing = useRef(false);
  const toastTimer = useRef<number | undefined>(undefined);

  const toast = useCallback((m: string) => {
    setToast(m); window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2400);
  }, []);

  const reload = useCallback(async () => {
    const list = await allRecords();
    setRecs(new Map(list.map((r) => [r.id, r])));
  }, []);

  const doSync = useCallback(async () => {
    if (!supabase || user.local || syncing.current) return;
    if (!navigator.onLine) { setSync('offline'); return; }
    syncing.current = true; setSync('syncing');
    try {
      const { changed } = await syncNow(user.id);
      if (changed) await reload();
      const t = nowIso(); setLastSynced(t); await setMeta('lastSynced', t);
      setSync('idle');
    } catch (e) {
      console.warn('sync failed', e);
      setSync(navigator.onLine ? 'error' : 'offline');
    } finally { syncing.current = false; }
  }, [user, reload]);

  const scheduleSync = useCallback(() => {
    window.clearTimeout(syncTimer.current);
    syncTimer.current = window.setTimeout(doSync, 1200);
  }, [doSync]);

  // open + first load
  useEffect(() => {
    let alive = true;
    (async () => {
      await openUserDb(user.id);
      setLastSynced(await getMeta<string>('lastSynced'));
      await reload();
      if (supabase && !user.local && navigator.onLine) {
        try { await syncNow(user.id); await reload(); setLastSynced(nowIso()); } catch (e) { console.warn(e); setSync('error'); }
      }
      // first run: seed the exercise library and profile
      const list = await allRecords();
      const fresh: Rec[] = [];
      if (!list.some((r) => r.kind === 'exercise')) {
        const t = nowIso();
        for (const s of seedExercises()) fresh.push({ id: s.id, kind: 'exercise', data: s.data, updated_at: t, dirty: 1 });
      }
      if (!list.some((r) => r.kind === 'profile')) {
        fresh.push({ id: 'profile', kind: 'profile', data: { ...DEFAULT_PROFILE, name: user.name || user.email.split('@')[0] }, updated_at: nowIso(), dirty: 1 });
      }
      if (fresh.length) { await putRecords(fresh); await reload(); scheduleSync(); }
      if (alive) setReady(true);
    })();
    return () => { alive = false; };
  }, [user, reload, scheduleSync]);

  // sync when coming back online / to the foreground, and every 60 s
  useEffect(() => {
    if (!supabase || user.local) return;
    const on = () => doSync();
    const vis = () => { if (document.visibilityState === 'visible') doSync(); };
    window.addEventListener('online', on);
    window.addEventListener('offline', () => setSync('offline'));
    document.addEventListener('visibilitychange', vis);
    const iv = window.setInterval(doSync, 60000);
    return () => { window.removeEventListener('online', on); document.removeEventListener('visibilitychange', vis); window.clearInterval(iv); };
  }, [user, doSync]);

  const write = useCallback((list: Rec[]) => {
    const m = new Map(recsRef.current); for (const r of list) m.set(r.id, r);
    recsRef.current = m; setRecs(m);
    putRecords(list).then(scheduleSync);
  }, [scheduleSync]);

  const save = useCallback(<T,>(kind: Kind, id: string, data: T) => {
    write([{ id, kind, data, updated_at: nowIso(), dirty: 1 }]);
  }, [write]);

  const remove = useCallback((kind: Kind, id: string) => {
    const cur = recsRef.current.get(id);
    write([{ id, kind, data: cur?.data ?? {}, deleted: true, updated_at: nowIso(), dirty: 1 }]);
  }, [write]);

  const derived = useMemo(() => {
    const live = [...recs.values()].filter((r) => !r.deleted);
    const of = <T,>(k: Kind) => live.filter((r) => r.kind === k) as unknown as Entity<T>[];
    const exercises = of<Exercise>('exercise').sort((a, b) => a.data.name.localeCompare(b.data.name));
    const plans = of<Plan>('plan').sort((a, b) => (a.data.createdAt < b.data.createdAt ? -1 : 1));
    const weights = of<BodyWeight>('bodyweight').sort((a, b) => (a.data.date < b.data.date ? 1 : -1));
    const measures = of<Measure>('measure').sort((a, b) => (a.data.date < b.data.date ? 1 : -1));
    const exMap = new Map(exercises.map((e) => [e.id, e.data]));
    // Body-weight exercises count the body weight logged on or before the session (or the first one after it).
    const bodyAt = (iso: string) => (weights.find((w) => w.data.date <= iso.slice(0, 10)) || weights[weights.length - 1])?.data.kg;
    const allS = of<Session>('session').map((s) => ({ ...s, data: { ...s.data, entries: s.data.entries.map((e) => {
      const ex = exMap.get(e.exerciseId);
      return { ...e, bodyKg: ex?.type === 'bodyweight' && !ex.timed ? bodyAt(s.data.startedAt) : undefined };
    }) } }));
    const sessions = allS.filter((s) => s.data.status === 'done').sort((a, b) => (a.data.startedAt < b.data.startedAt ? 1 : -1));
    const active = allS.filter((s) => s.data.status === 'active').sort((a, b) => (a.data.startedAt < b.data.startedAt ? 1 : -1))[0] || null;
    const profile = { ...DEFAULT_PROFILE, ...((recs.get('profile')?.data as Profile) || {}) };
    return { exercises, exMap, plans, sessions, active, weights, measures, profile };
  }, [recs]);

  const startSession: Store['startSession'] = useCallback((o) => {
    const id = uid('s-');
    const s: Session = { planId: o.planId, name: o.name, startedAt: nowIso(), status: 'active', rest: o.rest ?? derived.profile.restDefault, entries: o.entries, current: Math.min(o.startAt ?? 0, Math.max(0, o.entries.length - 1)) };
    save('session', id, s);
    if (o.planId) { const p = recsRef.current.get(o.planId); if (p) save('plan', o.planId, { ...(p.data as Plan), lastUsed: s.startedAt }); }
    return id;
  }, [save, derived.profile.restDefault]);

  const updateActive = useCallback((fn: (s: Session) => Session) => {
    const a = derived.active; if (!a) return;
    const cur = (recsRef.current.get(a.id)?.data as Session) || a.data;
    save('session', a.id, fn(cur));
  }, [derived.active, save]);

  const finishActive = useCallback(() => {
    const a = derived.active; if (!a) return null;
    const cur = recsRef.current.get(a.id)?.data as Session;
    // drop sets that were never done; drop exercises with no done sets
    const entries = cur.entries.map((e) => ({ ...e, sets: e.sets.filter((x) => x.done) })).filter((e) => e.sets.length);
    save('session', a.id, { ...cur, entries, status: 'done', endedAt: nowIso(), restUntil: undefined, restTotal: undefined });
    // Next time the training starts with the weights used today.
    const plan = cur.planId ? recsRef.current.get(cur.planId) : undefined;
    if (cur.planId && plan && !plan.deleted) {
      const p = plan.data as Plan;
      const items = p.items.map((it) => {
        const done = entries.find((e) => e.exerciseId === it.exerciseId)?.sets;
        return done?.length ? { ...it, sets: it.sets.map((st, i) => ({ ...st, w: (done[i] || done[done.length - 1]).w })) } : it;
      });
      save('plan', cur.planId, { ...p, items });
    }
    return a.id;
  }, [derived.active, save]);

  const discardActive = useCallback(() => { const a = derived.active; if (a) remove('session', a.id); }, [derived.active, remove]);

  const replaceAll = useCallback(async (list: Rec[]) => {
    const t = nowIso();
    const current = [...recsRef.current.values()];
    const incoming = new Map(list.map((r) => [r.id, r]));
    const out: Rec[] = list.map((r) => ({ ...r, updated_at: t, dirty: 1 as const }));
    for (const c of current) if (!incoming.has(c.id) && !c.deleted) out.push({ ...c, deleted: true, updated_at: t, dirty: 1 });
    await putRecords(out); await reload(); scheduleSync();
  }, [reload, scheduleSync]);

  const value: Store = {
    user, ready, ...derived, sync, lastSynced, save, remove, syncNow: doSync,
    startSession, updateActive, finishActive, discardActive, toast, toastMsg, replaceAll,
    allRecs: () => [...recsRef.current.values()].filter((r) => !r.deleted).map(({ dirty: _d, ...r }) => r as Rec),
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
