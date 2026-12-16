import type { Exercise, Plan, Session } from './types';
import { dayIndex, e1rm, sessionDuration, sessionVolume, startOfMonth, startOfWeek } from './util';

type S = { id: string; data: Session };

export function inRange(list: S[], from: Date, to: Date) {
  return list.filter((s) => { const t = new Date(s.data.startedAt); return t >= from && t < to; });
}

export function periodRange(kind: 'week' | 'month' | 'year', offset = 0) {
  const n = new Date();
  if (kind === 'week') { const a = startOfWeek(n); a.setDate(a.getDate() + 7 * offset); const b = new Date(a); b.setDate(b.getDate() + 7); return [a, b] as const; }
  if (kind === 'month') { const a = new Date(n.getFullYear(), n.getMonth() + offset, 1); const b = new Date(n.getFullYear(), n.getMonth() + offset + 1, 1); return [a, b] as const; }
  const a = new Date(n.getFullYear() + offset, 0, 1); const b = new Date(n.getFullYear() + offset + 1, 0, 1); return [a, b] as const;
}

export function summary(list: S[]) {
  const vol = list.reduce((a, s) => a + sessionVolume(s.data), 0);
  const time = list.reduce((a, s) => a + sessionDuration(s.data), 0);
  return { count: list.length, volume: vol, time, avg: list.length ? time / list.length : 0 };
}

export function pctChange(cur: number, prev: number) { if (!prev) return cur ? null : 0; return Math.round(((cur - prev) / prev) * 100); }

/** Consecutive weeks (Mon–Sun) with at least one training, counting back from this week. */
export function weekStreak(sessions: S[]) {
  const weeks = new Set(sessions.map((s) => startOfWeek(new Date(s.data.startedAt)).getTime()));
  let w = startOfWeek();
  if (!weeks.has(w.getTime())) w.setDate(w.getDate() - 7);
  let n = 0;
  while (weeks.has(w.getTime())) { n++; w = new Date(w); w.setDate(w.getDate() - 7); }
  return n;
}
export function bestStreak(sessions: S[]) {
  const weeks = [...new Set(sessions.map((s) => startOfWeek(new Date(s.data.startedAt)).getTime()))].sort((a, b) => a - b);
  let best = 0, run = 0, prev = 0;
  for (const w of weeks) { run = prev && Math.round((w - prev) / 604800000) === 1 ? run + 1 : 1; best = Math.max(best, run); prev = w; }
  return best;
}

export function weekDays(sessions: S[]) {
  const a = startOfWeek(); const b = new Date(a); b.setDate(b.getDate() + 7);
  const done = new Set(inRange(sessions, a, b).map((s) => dayIndex(new Date(s.data.startedAt))));
  return done;
}

export function perWeek(sessions: S[], weeks = 6) {
  const out: { start: Date; count: number }[] = [];
  const cur = startOfWeek();
  for (let i = weeks - 1; i >= 0; i--) {
    const a = new Date(cur); a.setDate(a.getDate() - 7 * i); const b = new Date(a); b.setDate(b.getDate() + 7);
    out.push({ start: a, count: inRange(sessions, a, b).length });
  }
  return out;
}

export function muscleSplit(list: S[], ex: Map<string, Exercise>) {
  const m = new Map<string, number>(); let total = 0;
  for (const s of list) for (const e of s.data.entries) {
    const n = e.sets.filter((x) => x.done).length; const mu = ex.get(e.exerciseId)?.muscles[0] || 'Other';
    m.set(mu, (m.get(mu) || 0) + n); total += n;
  }
  return [...m.entries()].sort((a, b) => b[1] - a[1]).map(([name, n]) => ({ name, sets: n, pct: total ? Math.round((n / total) * 100) : 0 }));
}

export interface ExHistoryItem { sessionId: string; date: string; sets: { w: number; r: number }[]; best: { w: number; r: number }; e1rm: number; volume: number }

export function exerciseHistory(exId: string, sessions: S[]): ExHistoryItem[] {
  const out: ExHistoryItem[] = [];
  for (const s of sessions) for (const e of s.data.entries) {
    if (e.exerciseId !== exId) continue;
    const sets = e.sets.filter((x) => x.done);
    if (!sets.length) continue;
    const best = sets.reduce((a, x) => (x.w > a.w || (x.w === a.w && x.r > a.r) ? x : a), sets[0]);
    out.push({ sessionId: s.id, date: s.data.startedAt, sets: sets.map(({ w, r }) => ({ w, r })), best: { w: best.w, r: best.r }, e1rm: Math.max(...sets.map((x) => e1rm(x.w, x.r))), volume: sets.reduce((a, x) => a + x.w * x.r, 0) });
  }
  return out.sort((a, b) => (a.date < b.date ? 1 : -1));
}

/** Records beaten in this session compared with all earlier sessions. */
export function sessionRecords(session: S, all: S[], ex: Map<string, Exercise>) {
  const before = all.filter((s) => s.id !== session.id && s.data.startedAt < session.data.startedAt);
  const recs: { exerciseId: string; name: string; text: string; delta: string }[] = [];
  for (const e of session.data.entries) {
    const sets = e.sets.filter((x) => x.done); if (!sets.length) continue;
    const isBw = ex.get(e.exerciseId)?.type === 'bodyweight';
    const hist = exerciseHistory(e.exerciseId, before);
    if (!hist.length) continue;
    if (isBw) {
      const prevR = Math.max(...hist.flatMap((h) => h.sets.map((x) => x.r)));
      const r = Math.max(...sets.map((x) => x.r));
      if (r > prevR) recs.push({ exerciseId: e.exerciseId, name: e.name, text: `${r} reps`, delta: `+${r - prevR}` });
    } else {
      const prevW = Math.max(...hist.map((h) => h.best.w));
      const best = sets.reduce((a, x) => (x.w > a.w ? x : a), sets[0]);
      if (best.w > prevW) recs.push({ exerciseId: e.exerciseId, name: e.name, text: `${best.w} kg × ${best.r}`, delta: `+${Math.round((best.w - prevW) * 100) / 100} kg` });
    }
  }
  return recs;
}

export function lastSetsFor(exId: string, sessions: S[]) {
  for (const s of sessions) for (const e of s.data.entries) if (e.exerciseId === exId) { const d = e.sets.filter((x) => x.done); if (d.length) return d.map(({ w, r }) => ({ w, r })); }
  return null;
}

export function todaysPlan(plans: { id: string; data: Plan }[]) {
  const d = dayIndex();
  const today = plans.find((p) => p.data.days.includes(d));
  if (today) return { plan: today, when: 'Today' };
  for (let i = 1; i < 7; i++) {
    const di = (d + i) % 7; const p = plans.find((x) => x.data.days.includes(di));
    if (p) return { plan: p, when: i === 1 ? 'Tomorrow' : ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'][di] };
  }
  const recent = [...plans].sort((a, b) => ((a.data.lastUsed || '') < (b.data.lastUsed || '') ? -1 : 1))[0];
  return recent ? { plan: recent, when: 'Up next' } : null;
}

export function monthStart() { return startOfMonth(); }
