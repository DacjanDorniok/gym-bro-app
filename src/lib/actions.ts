import { useCallback } from 'react';
import { useStore } from '../store';
import { useNav } from '../nav';
import { lastSetsFor } from './stats';
import type { Plan, SessionEntry } from './types';

/** Shared "start training" flows used from Home, Trainings, Exercises and the widget-style quick actions. */
export function useStart() {
  const store = useStore();
  const nav = useNav();

  const entryFor = useCallback((exerciseId: string, planned?: { w: number; r: number }[], rest?: number): SessionEntry | null => {
    const ex = store.exMap.get(exerciseId); if (!ex) return null;
    const base = planned && planned.length ? planned : lastSetsFor(exerciseId, store.sessions) || ex.defaultSets;
    const sets = (base.length ? base : [{ w: 0, r: 10 }]).map((s) => ({ w: s.w, r: s.r, done: false }));
    return { exerciseId, name: ex.name, sets, ...(rest !== undefined ? { rest } : {}) };
  }, [store.exMap, store.sessions]);

  const guard = useCallback((go: () => void) => {
    if (store.active) { store.toast('Finish or discard your current training first'); nav.reset(); nav.push({ name: 'live' }); return; }
    go();
  }, [store, nav]);

  const startPlan = useCallback((planId: string, startAt = 0) => guard(() => {
    const p = store.plans.find((x) => x.id === planId); if (!p) return;
    const plan: Plan = p.data;
    // deleted exercises are left out, so find the start position again by item, not by index
    const made = [...plan.items, ...(plan.oneOff || [])].map((it, i) => ({ i, e: entryFor(it.exerciseId, it.sets, it.rest) })).filter((x) => x.e);
    const entries = made.map((x) => x.e) as SessionEntry[];
    const at = Math.max(0, made.findIndex((x) => x.i === startAt));
    if (plan.oneOff?.length) store.save<Plan>('plan', planId, { ...plan, oneOff: undefined });
    store.startSession({ planId, name: plan.name, entries, rest: plan.rest, startAt: at });
    nav.reset(); nav.push({ name: 'live' });
  }), [guard, store, entryFor, nav]);

  const startExercise = useCallback((exerciseId: string) => guard(() => {
    const e = entryFor(exerciseId); if (!e) return;
    store.startSession({ name: e.name, entries: [e] });
    nav.reset(); nav.push({ name: 'live' });
  }), [guard, entryFor, store, nav]);

  const startFree = useCallback(() => guard(() => {
    store.startSession({ name: 'Free training', entries: [] });
    nav.reset(); nav.push({ name: 'live' });
  }), [guard, store, nav]);

  return { startPlan, startExercise, startFree, entryFor };
}
