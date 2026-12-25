import { useEffect, useRef, useState } from 'react';
import { useStore } from './store';
import { useNav } from './nav';
import { useStart } from './lib/actions';
import { daysLabel } from './screens/Trainings';
import { todaysPlan } from './lib/stats';
import type { Session } from './lib/types';

/**
 * Bridge to the Android app (android/ in this repo). The Android shell shows this web app and injects
 * `GymBroNative`. The running training is mirrored to the shell, which draws the home screen widget and the
 * lock screen controls from it. Changes made there come back with a higher `rev`.
 * In a normal browser none of this runs.
 */
interface Port { postMessage: (m: string) => void; onmessage: ((e: { data: string }) => void) | null }
type FromNative =
  | { type: 'state'; id: string | null; session: Session | null; rev: number; dirty: boolean }
  | { type: 'open'; target: 'live' | 'finish' | 'addExercise' | 'start' | 'home'; planId?: string }
  | { type: 'back' };

const port = (window as unknown as { GymBroNative?: Port }).GymBroNative;
export const isAndroidApp = !!port;
export const toNative = (m: Record<string, unknown>) => port?.postMessage(JSON.stringify(m));

if (port) {
  // Web features that an Android WebView lacks
  const nav = navigator as unknown as Record<string, unknown>;
  Object.defineProperty(nav, 'share', { configurable: true, value: async (d: { title?: string; text?: string }) => toNative({ type: 'share', title: d.title || '', text: d.text || '' }) });
  Object.defineProperty(nav, 'wakeLock', { configurable: true, value: { request: async () => { toNative({ type: 'awake', on: true }); return { release: async () => toNative({ type: 'awake', on: false }) }; } } });
}

/** Finish or add an exercise, asked for from the widget. The live screen picks it up when it opens. */
let pendingLive: 'finish' | 'addExercise' | null = null;
export const takePendingLive = () => { const p = pendingLive; pendingLive = null; return p; };

function goBack(tabIsHome: boolean, goHome: () => void) {
  const scrims = document.querySelectorAll<HTMLElement>('.scrim');
  if (scrims.length) { scrims[scrims.length - 1].click(); return; }
  const screens = document.querySelectorAll<HTMLElement>('.app > .screen:not([inert])');
  const btn = screens[screens.length - 1]?.querySelector<HTMLElement>('.hdr > .icon-btn:first-child');
  if (btn) btn.click(); else if (!tabIsHome) goHome(); else toNative({ type: 'exit' });
}

export function NativeBridge() {
  const store = useStore(); const nav = useNav(); const { startPlan } = useStart();
  const [rev, setRev] = useState<number | null>(null); // null until the shell has told us its state
  const ref = useRef({ store, nav, startPlan }); ref.current = { store, nav, startPlan };
  const queue = useRef<FromNative[]>([]);

  useEffect(() => {
    if (!port) return;
    let synced = false;
    const open = (m: Extract<FromNative, { type: 'open' }>) => {
      const { store: s, nav: n, startPlan: start } = ref.current;
      if (m.target === 'start' && m.planId) { if (!s.active) { start(m.planId); return; } }
      n.reset('home');
      if (s.active && m.target !== 'home') { pendingLive = m.target === 'finish' || m.target === 'addExercise' ? m.target : null; n.push({ name: 'live' }); }
    };
    port.onmessage = (e) => {
      const m = JSON.parse(e.data) as FromNative;
      if (m.type === 'state') {
        const { store: s } = ref.current;
        if (m.dirty && m.session && s.active?.id === m.id) s.save('session', m.id!, m.session);
        toNative({ type: 'ack', rev: m.rev });
        setRev(m.rev);
        if (!synced) { synced = true; window.setTimeout(() => { queue.current.splice(0).forEach((q) => q.type === 'open' && open(q)); }, 60); }
      } else if (m.type === 'open') { if (synced) window.setTimeout(() => open(m), 80); else queue.current.push(m); } // after the state that arrives with it
      else if (m.type === 'back') goBack(ref.current.nav.tab === 'home', () => ref.current.nav.setTab('home'));
    };
    toNative({ type: 'pull' });
    const vis = () => { if (document.visibilityState === 'visible') toNative({ type: 'pull' }); };
    document.addEventListener('visibilitychange', vis);
    return () => { document.removeEventListener('visibilitychange', vis); port.onmessage = null; };
  }, []);

  // Mirror the running training, or what to offer when there is none
  const active = store.active; const tp = todaysPlan(store.plans);
  const ex: Record<string, { bw: boolean; timed: boolean }> = {};
  for (const e of active?.data.entries || []) { const x = store.exMap.get(e.exerciseId); ex[e.exerciseId] = { bw: x?.type === 'bodyweight', timed: !!x?.timed }; }
  const idle = tp && tp.plan.data.items.length ? { planId: tp.plan.id, when: tp.when === 'Today' ? 'Today’s plan' : tp.when === 'Up next' ? 'Up next' : `Next: ${tp.when}`, name: tp.plan.data.name, sub: `${tp.plan.data.items.length} exercises · ${daysLabel(tp.plan.data)}` } : null;
  const msg = JSON.stringify({ id: active?.id ?? null, session: active?.data ?? null, ex, step: store.profile.weightStep, idle });
  useEffect(() => { if (port && rev !== null) toNative({ type: 'session', seen: rev, ...JSON.parse(msg) }); }, [msg, rev]);
  return null;
}
