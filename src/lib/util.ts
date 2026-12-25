import type { Exercise, Session, SessionEntry, SessionSet } from './types';

export const uid = (p = '') => p + crypto.randomUUID();
export const nowIso = () => new Date().toISOString();

export function dayIndex(d = new Date()) { return (d.getDay() + 6) % 7; } // Mon = 0
export function startOfWeek(d = new Date()) {
  const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - dayIndex(x)); return x;
}
export function startOfMonth(d = new Date()) { return new Date(d.getFullYear(), d.getMonth(), 1); }
export function sameDay(a: Date, b: Date) { return a.toDateString() === b.toDateString(); }
export function ymd(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export function isoWeek(d: Date) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - day);
  const y = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return Math.ceil(((t.getTime() - y.getTime()) / 86400000 + 1) / 7);
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const monthName = (m: number) => MONTHS[m];
export function fmtDate(iso: string, withYear = false) {
  const d = new Date(iso);
  return `${WD[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]}${withYear ? ' ' + d.getFullYear() : ''}`;
}
export function fmtShort(iso: string) { const d = new Date(iso); return `${d.getDate()} ${MONTHS[d.getMonth()]}`; }
export function relDay(iso: string) {
  const d = new Date(iso); const t = new Date();
  const diff = Math.round((startDay(t).getTime() - startDay(d).getTime()) / 86400000);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Yesterday';
  if (diff < 7) return `${diff} days ago`;
  return fmtShort(iso);
}
function startDay(d: Date) { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; }

export function clock(sec: number) {
  sec = Math.max(0, Math.floor(sec));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
export function dur(sec: number) {
  const m = Math.round(sec / 60);
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`;
}
export function hm(sec: number) { const m = Math.round(sec / 60); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`; }
export function num(n: number, d = 1) {
  const r = Math.round(n * 10 ** d) / 10 ** d;
  return r.toLocaleString('en-US', { maximumFractionDigits: d }).replace(/,/g, ' ');
}
export const kg = (w: number) => num(w, 2);

/** One set as text: "80 kg × 8", "+10 kg × 8", "12 reps", "60 s". */
export function setText(ex: Pick<Exercise, 'type' | 'timed'> | undefined, w: number, r: number) {
  const bw = ex?.type === 'bodyweight';
  const amount = ex?.timed ? `${r} s` : `${r}`;
  if (bw && !w) return ex?.timed ? amount : `${r} reps`;
  return `${bw ? '+' : ''}${kg(w)} kg × ${amount}`;
}

// ---------- Rest time ----------
export const REST_MIN = 15;
export const REST_MAX = 600;
/** The rest that applies to an exercise. `base` is the training's rest time (0 = timer off). */
export function restFor(base: number, own?: number) { return base > 0 ? own ?? base : 0; }
/** "90 s", "2 min", "2:30 min". */
export function fmtRest(sec: number) {
  if (sec < 120) return `${sec} s`;
  return sec % 60 ? `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')} min` : `${sec / 60} min`;
}
/** "1:30", used on the stepper and the preset chips. */
export const restClock = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;

/** Volume of one set. Body-weight exercises count the body weight plus any extra weight. */
export const setVolume = (s: SessionSet, bodyKg = 0) => (s.done ? (s.w + bodyKg) * s.r : 0);
export const entryVolume = (e: SessionEntry) => e.sets.reduce((b, x) => b + setVolume(x, e.bodyKg), 0);
export function sessionVolume(s: Session) { return s.entries.reduce((a, e) => a + entryVolume(e), 0); }
export function sessionSets(s: Session) { return s.entries.reduce((a, e) => a + e.sets.filter((x) => x.done).length, 0); }
export function sessionDuration(s: Session) {
  const end = s.endedAt ? new Date(s.endedAt).getTime() : Date.now();
  return Math.max(0, (end - new Date(s.startedAt).getTime()) / 1000);
}
export const e1rm = (w: number, r: number) => (r <= 0 ? 0 : r === 1 ? w : w * (1 + r / 30));

export function vibrate(ms: number | number[] = 30) { try { navigator.vibrate?.(ms); } catch { /* not on iOS */ } }

let actx: AudioContext | null = null;
export function unlockAudio() {
  try { actx = actx || new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)(); if (actx.state === 'suspended') actx.resume(); } catch { /* ignore */ }
}
export function beep(times = 3) {
  try {
    unlockAudio(); if (!actx) return;
    for (let i = 0; i < times; i++) {
      const o = actx.createOscillator(), g = actx.createGain();
      o.type = 'sine'; o.frequency.value = i === times - 1 ? 1320 : 880;
      const t = actx.currentTime + i * 0.28;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.35, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
      o.connect(g).connect(actx.destination); o.start(t); o.stop(t + 0.24);
    }
  } catch { /* ignore */ }
}
