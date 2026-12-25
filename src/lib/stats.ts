import type { Exercise, Plan, Session } from './types';
import { dayIndex, e1rm, entryVolume, num, sessionDuration, sessionVolume, setText, startOfWeek, ymd } from './util';

type S = { id: string; data: Session };

export function inRange<T extends S>(list: T[], from: Date, to: Date) {
  return list.filter((s) => { const t = new Date(s.data.startedAt); return t >= from && t < to; });
}

export function periodRange(kind: 'week' | 'month' | 'year', offset = 0) {
  const n = new Date();
  if (kind === 'week') { const a = startOfWeek(n); a.setDate(a.getDate() + 7 * offset); const b = new Date(a); b.setDate(b.getDate() + 7); return [a, b] as const; }
  if (kind === 'month') { const a = new Date(n.getFullYear(), n.getMonth() + offset, 1); const b = new Date(n.getFullYear(), n.getMonth() + offset + 1, 1); return [a, b] as const; }
  const a = new Date(n.getFullYear() + offset, 0, 1); const b = new Date(n.getFullYear() + offset + 1, 0, 1); return [a, b] as const;
}

/** The previous period up to the same point in time, so a half-finished month is not compared with a full one. */
export function prevToDate(kind: 'week' | 'month' | 'year') {
  const [start] = periodRange(kind); const [a, b] = periodRange(kind, -1);
  return [a, new Date(Math.min(b.getTime(), a.getTime() + (Date.now() - start.getTime())))] as const;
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
    out.push({ sessionId: s.id, date: s.data.startedAt, sets: sets.map(({ w, r }) => ({ w, r })), best: { w: best.w, r: best.r }, e1rm: Math.max(...sets.map((x) => e1rm(x.w, x.r))), volume: entryVolume(e) });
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
      if (r > prevR) { const b = sets.find((x) => x.r === r)!; recs.push({ exerciseId: e.exerciseId, name: e.name, text: setText(ex.get(e.exerciseId), b.w, b.r), delta: `+${r - prevR}` }); }
    } else {
      const prevW = Math.max(...hist.map((h) => h.best.w));
      const best = sets.reduce((a, x) => (x.w > a.w ? x : a), sets[0]);
      if (best.w > prevW) recs.push({ exerciseId: e.exerciseId, name: e.name, text: `${best.w} kg × ${best.r}`, delta: `+${num(best.w - prevW, 2)}` });
    }
  }
  return recs;
}

export function lastSetsFor(exId: string, sessions: S[]) {
  for (const s of sessions) for (const e of s.data.entries) if (e.exerciseId === exId) { const d = e.sets.filter((x) => x.done); if (d.length) return d.map(({ w, r }) => ({ w, r })); }
  return null;
}

/** Weekdays this plan is planned for in the week that starts on `week` (a Monday). */
export function plannedDays(p: Plan, week: Date) {
  if (p.every !== 2 || !p.anchor) return p.days;
  const diff = Math.round((week.getTime() - startOfWeek(new Date(p.anchor + 'T12:00:00')).getTime()) / 604800000);
  return diff % 2 === 0 ? p.days : [];
}

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export function todaysPlan(plans: { id: string; data: Plan }[]) {
  for (let i = 0; i < 14; i++) {
    const day = new Date(); day.setHours(12, 0, 0, 0); day.setDate(day.getDate() + i);
    const di = dayIndex(day); const wk = startOfWeek(day);
    const p = plans.find((x) => plannedDays(x.data, wk).includes(di));
    if (p) return { plan: p, when: i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : i < 7 ? WEEKDAYS[di] : `next ${WEEKDAYS[di]}` };
  }
  const recent = [...plans].sort((a, b) => ((a.data.lastUsed || '') < (b.data.lastUsed || '') ? -1 : 1))[0];
  return recent ? { plan: recent, when: 'Up next' } : null;
}

export const mondayOf = (d = new Date()) => ymd(startOfWeek(d));

/** Biggest weight increase in a session compared with the last time each exercise was done. */
export function bestGain(session: S, all: S[], ex: Map<string, Exercise>): string | null {
  const before = all.filter((s) => s.id !== session.id && s.data.startedAt < session.data.startedAt);
  let kg = 0, reps = 0;
  for (const e of session.data.entries) {
    const prev = exerciseHistory(e.exerciseId, before)[0]; const sets = e.sets.filter((x) => x.done);
    if (!prev || !sets.length) continue;
    kg = Math.max(kg, Math.max(...sets.map((x) => x.w)) - prev.best.w);
    if (ex.get(e.exerciseId)?.type === 'bodyweight') reps = Math.max(reps, Math.max(...sets.map((x) => x.r)) - Math.max(...prev.sets.map((x) => x.r)));
  }
  return kg > 0 ? `+${num(kg, 2)} kg` : reps > 0 ? `+${reps} reps` : null;
}

/** What changed for one exercise compared with the previous session it was in. */
export function entryChange(e: Session['entries'][number], prev: ExHistoryItem | undefined, ex: Exercise | undefined): { sub: string; delta: string; tone: 'up' | 'same' | 'down' | 'new' } {
  const sets = e.sets.filter((x) => x.done);
  const best = sets.reduce((a, x) => (x.w > a.w || (x.w === a.w && x.r > a.r) ? x : a), sets[0]);
  const txt = setText(ex, best.w, best.r);
  if (!prev) return { sub: `${txt} · first time`, delta: 'new', tone: 'new' };
  const dw = Math.round((best.w - prev.best.w) * 100) / 100;
  if (dw) return { sub: `${txt} · was ${num(prev.best.w, 2)} kg`, delta: `${dw > 0 ? '+' : '−'}${num(Math.abs(dw), 2)} kg`, tone: dw > 0 ? 'up' : 'down' };
  const ds = sets.length - prev.sets.length;
  if (ds) return { sub: `${sets.length} set${sets.length === 1 ? '' : 's'} · was ${prev.sets.length}`, delta: `${ds > 0 ? '+' : '−'}${Math.abs(ds)} set${Math.abs(ds) === 1 ? '' : 's'}`, tone: ds > 0 ? 'up' : 'down' };
  const dr = best.r - prev.best.r; const unit = ex?.timed ? 's' : Math.abs(dr) === 1 ? 'rep' : 'reps';
  if (dr) return { sub: `${txt} · was ${prev.best.r}`, delta: `${dr > 0 ? '+' : '−'}${Math.abs(dr)} ${unit}`, tone: dr > 0 ? 'up' : 'down' };
  return { sub: `${txt} · same as last`, delta: '=', tone: 'same' };
}

export interface Gain { id: string; name: string; from: number; to: number; diff: number; unit: string }
const DAY = 86400000;
export const daysAgo = (n: number) => new Date(Date.now() - n * DAY);

/** Progress per exercise in the last `days`: first session in that time compared with the best one. */
export function gains(exercises: { id: string; data: Exercise }[], sessions: S[], days = 90): Map<string, Gain> {
  const recent = sessions.filter((s) => new Date(s.data.startedAt) >= daysAgo(days));
  const out = new Map<string, Gain>();
  for (const e of exercises) {
    const h = exerciseHistory(e.id, recent); if (!h.length) continue;
    const reps = e.data.type === 'bodyweight';
    const val = (x: ExHistoryItem) => (reps ? Math.max(...x.sets.map((s) => s.r)) : x.best.w);
    const from = val(h[h.length - 1]), to = Math.max(...h.map(val));
    out.set(e.id, { id: e.id, name: e.data.name, from, to, diff: Math.round((to - from) * 100) / 100, unit: reps ? (e.data.timed ? 's' : 'reps') : 'kg' });
  }
  return out;
}

/** The muscle group whose volume grew the most: last 3 months against the 3 months before. */
export function fastestMuscle(sessions: S[], ex: Map<string, Exercise>) {
  const vol = (from: Date, to: Date) => {
    const m = new Map<string, number>();
    for (const s of inRange(sessions, from, to)) for (const e of s.data.entries) { const mu = ex.get(e.exerciseId)?.muscles[0]; if (mu) m.set(mu, (m.get(mu) || 0) + entryVolume(e)); }
    return m;
  };
  const cur = vol(daysAgo(90), new Date(Date.now() + DAY)), prev = vol(daysAgo(180), daysAgo(90));
  let best: { name: string; pct: number } | null = null;
  for (const [name, v] of cur) { const p = prev.get(name); if (!p) continue; const pct = Math.round(((v - p) / p) * 100); if (pct > 0 && (!best || pct > best.pct)) best = { name, pct }; }
  return best;
}

/** All-time bests of one exercise with the day each one was set. */
export function personalRecords(id: string, sessions: S[], ex: Exercise) {
  const h = [...exerciseHistory(id, sessions)].reverse(); // oldest first, so ties keep the first date
  const all = h.flatMap((x) => x.sets.map((s) => ({ ...s, date: x.date })));
  if (!all.length) return [];
  const top = (f: (s: (typeof all)[number]) => number) => all.reduce((a, s) => (f(s) > f(a) ? s : a), all[0]);
  const heavy = top((s) => s.w * 1000 + s.r), rm = top((s) => e1rm(s.w, s.r)), reps = top((s) => s.r * 10000 + s.w), vol = top((s) => s.w * s.r);
  const out: { label: string; text: string; date: string }[] = [];
  if (heavy.w > 0) out.push({ label: 'Heaviest weight', text: setText(ex, heavy.w, heavy.r), date: heavy.date });
  if (ex.type === 'weight' && !ex.timed && rm.w > 0) out.push({ label: 'Est. 1 rep max', text: `${num(e1rm(rm.w, rm.r), 0)} kg`, date: rm.date });
  out.push(ex.timed ? { label: 'Longest set', text: `${reps.r} s${reps.w ? ` × ${num(reps.w, 2)} kg` : ''}`, date: reps.date } : { label: 'Most reps', text: reps.w ? `${reps.r} × ${num(reps.w, 2)} kg` : `${reps.r} reps`, date: reps.date });
  if (vol.w > 0 && !ex.timed) out.push({ label: 'Best set volume', text: `${num(vol.w, 2)} kg × ${vol.r} · ${num(vol.w * vol.r, 0)} kg`, date: vol.date });
  return out;
}
