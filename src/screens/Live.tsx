import { useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '../store';
import { useNav } from '../nav';
import { useStart } from '../lib/actions';
import { ActionSheet, BigStepper, Button, Confirm, ContextPill, Dialog, Emblem, Empty, Icon, IconBtn, Lead, NavHeader, Row, Section, Sheet, Stat, useNow } from '../ui/kit';
import { RestSheet } from '../ui/RestSheet';
import { ExercisePicker } from '../ui/Picker';
import { entryChange, exerciseHistory, inRange, pctChange, periodRange, sessionRecords } from '../lib/stats';
import type { Plan, Session, SessionSet } from '../lib/types';
import { isAndroidApp, takePendingLive } from '../native';
import { beep, clock, dur, fmtDate, fmtRest, nowIso, num, restFor, sessionDuration, sessionSets, sessionVolume, setText, uid, vibrate } from '../lib/util';

function firstOpen(sets: SessionSet[]) { const i = sets.findIndex((s) => !s.done); return i; }
function nextOpenEntry(s: Session, from: number) {
  for (let k = 1; k <= s.entries.length; k++) { const i = (from + k) % s.entries.length; if (firstOpen(s.entries[i].sets) >= 0) return i; }
  return -1;
}

export function Live() {
  const store = useStore();
  const nav = useNav();
  const { entryFor } = useStart();
  const now = useNow(250);
  const active = store.active;
  const [finishAsk, setFinishAsk] = useState(false);
  const [allDone, setAllDone] = useState(false);
  const [switcher, setSwitcher] = useState(false);
  const [picker, setPicker] = useState(false);
  const [editSet, setEditSet] = useState<number | null>(null);
  const [restSheet, setRestSheet] = useState(false);
  const [discard, setDiscard] = useState(false);
  const beeped = useRef<string | undefined>(undefined);

  // keep the screen awake during a training (iOS 16.4+)
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null;
    const req = async () => { try { lock = await (navigator as unknown as { wakeLock: { request: (t: string) => Promise<typeof lock> } }).wakeLock?.request('screen'); } catch { /* unsupported */ } };
    req();
    const vis = () => { if (document.visibilityState === 'visible') req(); };
    document.addEventListener('visibilitychange', vis);
    return () => { document.removeEventListener('visibilitychange', vis); lock?.release().catch(() => {}); };
  }, []);

  const s = active?.data;
  const restLeft = s?.restUntil ? (new Date(s.restUntil).getTime() - now) / 1000 : 0;
  const resting = restLeft > 0;

  // rest finished: beep once
  useEffect(() => {
    if (!s?.restUntil) return;
    if (restLeft <= 0 && beeped.current !== s.restUntil) {
      beeped.current = s.restUntil; if (!isAndroidApp) { beep(3); vibrate([200, 100, 200]); } // the Android app rings by itself
      store.updateActive((x) => ({ ...x, restUntil: undefined, restTotal: undefined }));
    }
  }, [restLeft, s?.restUntil, store]);

  // opened from "Finish" or "Add exercise" on the Android widget
  useEffect(() => { const p = takePendingLive(); if (p === 'finish') setFinishAsk(true); if (p === 'addExercise') setPicker(true); }, []);
  // show the timer or the next set, wherever the list was scrolled to
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => { body.current?.scrollTo({ top: 0, behavior: 'smooth' }); }, [resting, s?.current]);

  if (!active || !s) {
    return <><div className="statusbar-space" /><NavHeader title="Training" onBack={() => nav.pop()} /><div className="content"><Empty ctx="training" title="No training running" text="Start a training from Home or Training." /></div></>;
  }

  const entry = s.entries[s.current];
  const setIdx = entry ? firstOpen(entry.sets) : -1;
  const curSet = entry && setIdx >= 0 ? entry.sets[setIdx] : null;
  const ex = entry ? store.exMap.get(entry.exerciseId) : undefined;
  const rest = entry ? restFor(s.rest, entry.rest) : s.rest; // this exercise's own rest time, or the training's
  const ownRest = !!entry && entry.rest !== undefined && s.rest > 0;
  const plan = s.planId ? store.plans.find((p) => p.id === s.planId) : undefined;

  const upd = (fn: (x: Session) => Session) => store.updateActive(fn);
  // Changing the current set also updates the following sets that still had the same value,
  // so a weight bump carries forward to the rest of the exercise.
  const setCur = (patch: Partial<SessionSet>) => upd((x) => ({ ...x, entries: x.entries.map((e, i) => {
    if (i !== x.current) return e;
    const k = firstOpen(e.sets); const prev = e.sets[k];
    return { ...e, sets: e.sets.map((st, j) => {
      if (j === k) return { ...st, ...patch };
      if (j > k && !st.done) return { ...st, ...(patch.w !== undefined && st.w === prev.w ? { w: patch.w } : {}), ...(patch.r !== undefined && st.r === prev.r ? { r: patch.r } : {}) };
      return st;
    }) };
  }) }));

  const complete = () => {
    if (!entry || setIdx < 0) return;
    vibrate(20);
    let finishedAll = false;
    upd((x) => {
      const entries = x.entries.map((e, i) => (i !== x.current ? e : { ...e, sets: e.sets.map((st, j) => (j === setIdx ? { ...st, done: true, at: nowIso() } : st)) }));
      let current = x.current;
      const y = { ...x, entries };
      if (firstOpen(entries[current].sets) < 0) { const n = nextOpenEntry(y, current); if (n >= 0) current = n; else finishedAll = true; }
      // The set just done decides how long the rest is, also when the next set is a different exercise.
      const sec = finishedAll ? 0 : restFor(x.rest, x.entries[x.current].rest);
      return { ...y, current, restUntil: sec ? new Date(Date.now() + sec * 1000).toISOString() : undefined, restTotal: sec || undefined };
    });
    if (finishedAll) setAllDone(true);
  };
  const skipSet = () => {
    if (!entry || setIdx < 0) return;
    let finishedAll = false;
    upd((x) => {
      const entries = x.entries.map((e, i) => (i !== x.current ? e : { ...e, sets: e.sets.filter((_, j) => j !== setIdx) }));
      let current = x.current; const y = { ...x, entries };
      if (firstOpen(entries[current].sets) < 0) { const n = nextOpenEntry(y, current); if (n >= 0) current = n; else finishedAll = true; }
      return { ...y, current };
    });
    if (finishedAll) setAllDone(true);
  };
  const addSet = () => upd((x) => ({ ...x, entries: x.entries.map((e, i) => { if (i !== x.current) return e; const l = e.sets[e.sets.length - 1] || { w: 0, r: 10 }; return { ...e, sets: [...e.sets, { w: l.w, r: l.r, done: false }] }; }) }));
  const finish = () => {
    const hasDone = sessionSets(s) > 0;
    if (!hasDone) { store.discardActive(); store.toast('Training discarded: no sets logged'); nav.reset(); return; }
    const id = store.finishActive();
    if (id) nav.replace({ name: 'summary', id });
  };

  const shiftRest = (d: number) => upd((x) => {
    if (!x.restUntil) return x;
    const left = Math.max(1, (new Date(x.restUntil).getTime() - Date.now()) / 1000 + d);
    return { ...x, restUntil: new Date(Date.now() + left * 1000).toISOString(), restTotal: Math.max(left, (x.restTotal || rest) + d) };
  });
  const saveRest = (own: number | undefined, scope: 'session' | 'always') => {
    const base = s.rest || store.profile.restDefault || 90;
    upd((x) => ({ ...x, rest: base, entries: x.entries.map((e, i) => (i === x.current ? { ...e, rest: own } : e)) }));
    if (scope === 'always' && plan && entry) store.save<Plan>('plan', plan.id, { ...plan.data, rest: plan.data.rest || base, items: plan.data.items.map((it) => (it.exerciseId === entry.exerciseId ? { ...it, rest: own } : it)) });
    store.toast(own === undefined ? `${entry!.name} rests as long as the training` : own ? `${entry!.name}: ${fmtRest(own)} rest` : `${entry!.name}: no rest`);
  };
  const total = s.restTotal || rest || 1;

  return (
    <>
      <div className="live-glow" />
      <div className="statusbar-space" />
      <div className="hdr">
        <IconBtn name="chevron-down" label="Minimise" onClick={() => nav.pop()} />
        <div className="hdr-mid"><span className="data-m">{clock(sessionDuration(s))}</span></div>
        <button className="hdr-action" onClick={() => (sessionSets(s) ? setFinishAsk(true) : setDiscard(true))}>Finish</button>
      </div>

      {!s.entries.length ? (
        <div className="content">
          <Empty ctx="exercise" title="No exercises yet" text="This is a free training. Add an exercise to start logging sets." action={<div className="btns"><Button size="s" variant="secondary" icon="plus" onClick={() => setPicker(true)}>Add exercise</Button></div>} />
        </div>
      ) : (
        <div className="content with-footer" ref={body}>
          <button className="col gap-8" style={{ textAlign: 'left' }} onClick={() => setSwitcher(true)} aria-label={`Exercise ${s.current + 1} of ${s.entries.length}. Show all exercises`}>
            <span className="label-s t-secondary">Exercise {s.current + 1} of {s.entries.length}</span>
            <span className="segbar" style={{ width: '100%' }}>{s.entries.map((e, i) => <i key={i} className={firstOpen(e.sets) < 0 && e.sets.length ? 'on' : ''} />)}</span>
          </button>
          <button className="row gap-12 tap" style={{ textAlign: 'left' }} onClick={() => setSwitcher(true)}>
            <Emblem ctx="exercise" size={52} photo={ex?.photo} />
            <span className="grow col gap-2">
              <span className="h2 ellipsis">{entry?.name}</span>
              <span className="body-s t-muted ellipsis">{ex ? `${ex.muscles[0]} · ${ex.equipment}` : ''}</span>
            </span>
            <Icon name="chevron-down" size={18} className="chev" />
          </button>

          {resting ? (
            <div className="card col gap-12" style={{ borderRadius: 16, padding: 20, alignItems: 'center', textAlign: 'center' }}>
              <span className="label-s t-muted">Rest</span>
              <span className="rest-time" role="timer">{clock(restLeft + 0.99)}</span>
              <div className="bar-track"><i style={{ width: `${Math.max(0, Math.min(100, (1 - restLeft / total) * 100))}%`, background: 'var(--warning)' }} /></div>
              {entry && curSet && <span className="body-s t-secondary">Next: {setIdx === 0 ? `${entry.name} · ` : ''}set {setIdx + 1} of {entry.sets.length} · {setText(ex, curSet.w, curSet.r)}</span>}
              <div className="row gap-10">
                <Button size="s" variant="outline" label="15 seconds less" onClick={() => shiftRest(-15)}>−15 s</Button>
                <Button size="s" variant="outline" label="15 seconds more" onClick={() => shiftRest(15)}>+15 s</Button>
              </div>
            </div>
          ) : curSet ? (
            <div className="col" style={{ gap: 14 }}>
              <span className="label-m t-accent">Set {setIdx + 1} of {entry!.sets.length}</span>
              <div className="col gap-10">
                <BigStepper key={`w${s.current}-${setIdx}`} kind="weight" label={ex?.type === 'bodyweight' ? 'Extra weight in kg' : 'Weight in kg'} value={curSet.w} step={store.profile.weightStep} onChange={(w) => setCur({ w })} />
                <BigStepper key={`r${s.current}-${setIdx}`} kind="reps" label={ex?.timed ? 'Seconds' : 'Reps'} value={curSet.r} step={ex?.timed ? 5 : 1} decimals={0} onChange={(r) => setCur({ r })} />
              </div>
            </div>
          ) : (
            <Empty ctx="exercise" icon="check" title={`All sets done for ${entry?.name}`} text="Go on to the next exercise, or add another set." />
          )}

          <div className="col gap-6">
            {entry?.sets.map((st, j) => {
              const state = st.done ? 'done' : j === setIdx && !resting ? 'now' : 'next';
              return (
                <button key={j} className="set-row tap" onClick={() => setEditSet(j)} aria-label={`Set ${j + 1}, ${setText(ex, st.w, st.r)}${st.done ? ', done' : ''}. Edit`}>
                  <span className={`set-dot ${state}`}>{st.done ? <Icon name="check" size={14} /> : j + 1}</span>
                  <span className={`data-m grow ellipsis ${state === 'next' ? 't-muted' : ''}`}>{setText(ex, st.w, st.r)}</span>
                </button>
              );
            })}
          </div>
          {!resting && <div className="row between" style={{ minHeight: 40 }}>
            <button className="row gap-8 body-s t-muted hit" onClick={() => setRestSheet(true)} aria-label="Change rest time for this exercise">
              <Icon name="timer" size={16} style={ownRest ? { color: 'var(--warning)' } : undefined} />
              <span>{!s.rest ? 'Rest timer is off' : !rest ? 'No rest after this exercise' : <><span className={ownRest ? 't-warning' : ''}>{fmtRest(rest)}</span> rest after each set</>}</span>
            </button>
            <Button size="s" variant="outline" icon="plus" onClick={addSet}>Add set</Button>
          </div>}
        </div>
      )}

      {s.entries.length > 0 && (
        <div className="footer">
          {resting ? (
            <Button block glow icon="skip" onClick={() => upd((x) => ({ ...x, restUntil: undefined, restTotal: undefined }))}>Skip rest</Button>
          ) : curSet ? (
            <>
              <Button variant="secondary" block icon="skip" onClick={skipSet}>Skip</Button>
              <Button block glow icon="check" onClick={complete}>Complete set</Button>
            </>
          ) : (
            <Button block glow icon="arrow-right" onClick={() => { const n = nextOpenEntry(s, s.current); if (n >= 0) upd((x) => ({ ...x, current: n })); else setAllDone(true); }}>Next exercise</Button>
          )}
        </div>
      )}

      {allDone && (
        <Dialog>
          <span className="mark"><Icon name="check" size={28} /></span>
          <div className="h2">All {s.entries.length === 1 ? 'sets' : 'exercises'} done</div>
          <div className="body-m t-secondary">You finished {s.entries.length === 1 ? 'your exercise' : `all ${s.entries.length} exercises`}. Save the training, or keep going with extra sets.</div>
          <Button block glow onClick={() => { setAllDone(false); finish(); }}>Finish training</Button>
          <Button block variant="secondary" onClick={() => setAllDone(false)}>Keep training</Button>
        </Dialog>
      )}
      {finishAsk && (
        <Dialog onClose={() => setFinishAsk(false)}>
          <div className="h2">Finish training?</div>
          <div className="body-m t-secondary">{sessionSets(s)} sets logged in {dur(sessionDuration(s))}. Sets you didn’t complete won’t be saved.</div>
          <Button block glow onClick={() => { setFinishAsk(false); finish(); }}>Finish & save</Button>
          <Button block variant="secondary" onClick={() => setFinishAsk(false)}>Keep training</Button>
          <Button block variant="danger" onClick={() => { setFinishAsk(false); setDiscard(true); }}>Discard training</Button>
        </Dialog>
      )}
      {discard && <Confirm title="Discard this training?" text="Nothing from this session will be saved." confirm="Discard" onClose={() => setDiscard(false)} onConfirm={() => { store.discardActive(); nav.reset(); }} />}
      {switcher && (
        <Sheet onClose={() => setSwitcher(false)} title={s.name}>
          <div className="list">
            {s.entries.map((e, i) => {
              const d = e.sets.filter((x) => x.done).length; const done = d > 0 && d === e.sets.length;
              return (
                <div key={i} className="list-row raised" style={i === s.current ? { boxShadow: 'inset 0 0 0 1px var(--accent)' } : undefined}>
                  <button className="row-main" onClick={() => { upd((x) => (i === x.current ? x : { ...x, current: i, restUntil: undefined, restTotal: undefined })); setSwitcher(false); }}>
                    <span className="lead num" style={done ? { background: 'var(--accent)', color: 'var(--text-on-accent)' } : i === s.current ? { background: 'var(--accent-subtle)', color: 'var(--accent)' } : undefined}>{done ? <Icon name="check" size={20} /> : String(i + 1).padStart(2, '0')}</span>
                    <span className="row-text"><span className="body-m-strong ellipsis">{e.name}</span><span className="row-sub">{d} of {e.sets.length} sets{s.rest && e.rest !== undefined ? ` · ${e.rest ? fmtRest(e.rest) : 'no'} rest` : ''}</span></span>
                  </button>
                  {d === 0 && s.entries.length > 1 && <button className="hit chev" aria-label={`Remove ${e.name}`} onClick={() => upd((x) => { const entries = x.entries.filter((_, j) => j !== i); return { ...x, entries, current: Math.min(x.current > i ? x.current - 1 : x.current, entries.length - 1) }; })}><Icon name="x" size={18} /></button>}
                </div>
              );
            })}
          </div>
          <Button block variant="secondary" icon="plus" onClick={() => { setSwitcher(false); setPicker(true); }}>Add exercise</Button>
        </Sheet>
      )}
      {picker && <ExercisePicker title="Add to this training" onClose={() => setPicker(false)} onPick={(ids) => upd((x) => { const add = ids.map((id) => entryFor(id)).filter(Boolean) as Session['entries']; const entries = [...x.entries, ...add]; const cur = x.entries.length && firstOpen(x.entries[x.current].sets) >= 0 ? x.current : x.entries.length; return { ...x, entries, current: Math.min(cur, entries.length - 1) }; })} />}
      {editSet !== null && entry?.sets[editSet] && (
        <SetEditSheet set={entry.sets[editSet]} index={editSet} step={store.profile.weightStep} timed={ex?.timed} onClose={() => setEditSet(null)}
          onChange={(p) => upd((x) => ({ ...x, entries: x.entries.map((e, i) => (i !== x.current ? e : { ...e, sets: e.sets.map((st, j) => (j === editSet ? { ...st, ...p } : st)) })) }))}
          onDelete={() => { upd((x) => ({ ...x, entries: x.entries.map((e, i) => (i !== x.current ? e : { ...e, sets: e.sets.filter((_, j) => j !== editSet) })) })); setEditSet(null); }} />
      )}
      {restSheet && entry && <RestSheet mode="exercise" name={entry.name} base={s.rest} fallback={store.profile.restDefault || 90} own={entry.rest} askScope={!!plan?.data.items.some((it) => it.exerciseId === entry.exerciseId)} onClose={() => setRestSheet(false)} onSave={saveRest} />}
    </>
  );
}

function SetEditSheet({ set, index, step, timed, onClose, onChange, onDelete }: { set: SessionSet; index: number; step: number; timed?: boolean; onClose: () => void; onChange: (p: Partial<SessionSet>) => void; onDelete: () => void }) {
  return (
    <Sheet onClose={onClose} title={`Set ${index + 1}`} tag={set.done ? <span className="tag mint">Done</span> : undefined}>
      <BigStepper kind="weight" label="Weight in kg" value={set.w} step={step} onChange={(w) => onChange({ w })} />
      <BigStepper kind="reps" label={timed ? 'Seconds' : 'Reps'} value={set.r} step={timed ? 5 : 1} decimals={0} onChange={(r) => onChange({ r })} />
      <div className="row gap-10">
        {set.done ? <Button block variant="secondary" onClick={() => { onChange({ done: false, at: undefined }); onClose(); }}>Not done</Button> : <Button block variant="secondary" onClick={() => { onChange({ done: true, at: nowIso() }); onClose(); }}>Mark done</Button>}
        <Button variant="danger" block onClick={onDelete}>Delete</Button>
      </div>
      <Button block glow onClick={onClose}>Done</Button>
    </Sheet>
  );
}

const tileNum = (v: number) => (v < 10000 ? String(Math.round(v)) : num(v, 0));
const hhmm = (iso: string) => new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
type Sess = { id: string; data: Session };

/** One honest sentence about this session, compared with earlier ones of the same training. */
function sessionFeedback(sess: Sess, all: Sess[]) {
  const s = sess.data; const vol = sessionVolume(s);
  const same = all.filter((x) => x.id !== sess.id && x.data.startedAt < s.startedAt && (s.planId ? x.data.planId === s.planId : x.data.name === s.name));
  const prev = same[0];
  if (!prev) return { title: 'First time with this training', text: 'Next time you’ll see how it compares.' };
  const pct = pctChange(vol, sessionVolume(prev.data)) || 0;
  const days = (new Date(s.startedAt).getTime() - new Date(prev.data.startedAt).getTime()) / 86400000;
  const when = days < 7.5 ? `last ${new Date(prev.data.startedAt).toLocaleDateString('en-GB', { weekday: 'long' })}` : fmtDate(prev.data.startedAt);
  const month = inRange(same, ...periodRange('month')).map((x) => sessionVolume(x.data));
  const title = month.length && vol > Math.max(...month) ? `Best ${s.name} this month` : pct > 0 ? 'More volume than last time' : pct < 0 ? 'Lighter than last time' : 'Same volume as last time';
  return { title, text: `Volume ${pct > 0 ? '+' : pct < 0 ? '−' : '±'}${Math.abs(pct)}% compared to ${when}.` };
}

function SessionTiles({ s }: { s: Session }) {
  return (
    <div className="row stretch gap-8">
      <Stat label="Duration" value={clock(sessionDuration(s))} />
      <Stat label="Volume in kg" value={tileNum(sessionVolume(s))} />
      <Stat label="Sets" value={String(sessionSets(s))} />
    </div>
  );
}

export function Summary({ id }: { id: string }) {
  const store = useStore();
  const nav = useNav();
  const sess = store.sessions.find((x) => x.id === id);
  const recs = useMemo(() => (sess ? sessionRecords(sess, store.sessions, store.exMap) : []), [sess, store.sessions, store.exMap]);
  if (!sess) return null;
  const s = sess.data;
  const fb = sessionFeedback(sess, store.sessions);
  const rows = s.entries.filter((e) => !recs.some((r) => r.exerciseId === e.exerciseId));
  const savePlan = () => {
    const pid = uid('p-');
    const plan: Plan = { name: s.name === 'Free training' ? `Training ${fmtDate(s.startedAt)}` : s.name, description: '', days: [], rest: s.rest, items: s.entries.map((e) => ({ exerciseId: e.exerciseId, sets: e.sets.map(({ w, r }) => ({ w, r })), ...(e.rest !== undefined ? { rest: e.rest } : {}) })), createdAt: nowIso() };
    store.save('plan', pid, plan); store.save('session', id, { ...s, planId: pid }); store.toast('Saved as a training plan');
  };
  const share = () => {
    const text = [`${s.name} · ${fmtDate(s.startedAt)}`, `${dur(sessionDuration(s))} · ${num(sessionVolume(s), 0)} kg · ${sessionSets(s)} sets`, ...s.entries.map((e) => `${e.name}: ${e.sets.map((x) => setText(store.exMap.get(e.exerciseId), x.w, x.r)).join(', ')}`), ...recs.map((r) => `New record: ${r.name} ${r.text}`)].join('\n');
    if (navigator.share) navigator.share({ title: s.name, text }).catch(() => {});
    else navigator.clipboard?.writeText(text).then(() => store.toast('Copied to clipboard'));
  };
  return (
    <>
      <div className="band training" />
      <div className="statusbar-space" />
      <NavHeader title="Training summary" onBack={() => nav.reset()} backIcon="x" right={<IconBtn name="share" label="Share summary" onClick={share} />} />
      <div className="content with-footer">
        <div className="col gap-8" style={{ textAlign: 'center', alignItems: 'center', padding: '16px 0 4px' }}>
          <div className="display-l" style={{ overflowWrap: 'anywhere' }}>{s.name}</div>
          <div className="label-s t-muted">{fmtDate(s.startedAt)} · {hhmm(s.startedAt)} – {s.endedAt && hhmm(s.endedAt)}</div>
        </div>
        <SessionTiles s={s} />
        {recs.map((r) => (
          <div key={r.exerciseId} className="card row gap-12" style={{ background: 'var(--orchid-subtle)' }}>
            <Icon name="trophy" size={22} className="t-orchid" />
            <span className="row-text"><span className="body-m-strong t-orchid">New record</span><span className="body-s t-secondary ellipsis">{r.name} · {r.text}</span></span>
            <span className="data-m t-orchid">{r.delta}</span>
          </div>
        ))}
        <div className="card row gap-12">
          <span className="lead s36" style={{ background: 'var(--accent-subtle)', color: 'var(--accent)' }}><Icon name="trend" size={18} /></span>
          <span className="row-text"><span className="body-m-strong">{fb.title}</span><span className="body-s t-secondary">{fb.text}</span></span>
        </div>
        {rows.length > 0 && <Section title="Progress" />}
        <div className="list">
          {rows.map((e, i) => {
            const ex = store.exMap.get(e.exerciseId);
            const c = entryChange(e, exerciseHistory(e.exerciseId, store.sessions.filter((x) => x.data.startedAt < s.startedAt))[0], ex);
            return <Row key={i} lead={<Lead icon="dumbbell" photo={ex?.photo} />} title={e.name} sub={c.sub} right={<span className={`data-m ${c.tone === 'up' ? 't-accent' : 't-muted'}`}>{c.delta}</span>} />;
          })}
        </div>
        {!s.planId && <Button variant="secondary" block icon="clipboard" onClick={savePlan}>Save as training</Button>}
      </div>
      <div className="footer"><Button block glow onClick={() => nav.reset('home')}>Done</Button></div>
    </>
  );
}

export function SessionDetail({ id }: { id: string }) {
  const store = useStore();
  const nav = useNav();
  const { entryFor } = useStart();
  const [menu, setMenu] = useState(false);
  const [del, setDel] = useState(false);
  const [edit, setEdit] = useState<{ e: number; s: number } | null>(null);
  const [rename, setRename] = useState(false);
  const sess = store.sessions.find((x) => x.id === id);
  if (!sess) return <><div className="statusbar-space" /><NavHeader title="Training" onBack={nav.pop} /><div className="content"><Empty ctx="training" title="This training was deleted" /></div></>;
  const s = sess.data;
  const save = (ns: Session) => store.save('session', id, ns);
  const repeat = () => {
    if (store.active) { store.toast('Finish your current training first'); return; }
    const entries = s.entries.map((e) => entryFor(e.exerciseId, e.sets.map(({ w, r }) => ({ w, r })), e.rest)).filter(Boolean) as Session['entries'];
    store.startSession({ planId: s.planId, name: s.name, entries, rest: s.rest }); nav.push({ name: 'live' });
  };
  return (
    <>
      <div className="band training" />
      <div className="statusbar-space" />
      <NavHeader title={s.name} pill={<ContextPill ctx="training" label={fmtDate(s.startedAt)} icon="calendar" />} onBack={nav.pop} right={<IconBtn name="more" label="More" onClick={() => setMenu(true)} />} />
      <div className="content with-footer">
        <SessionTiles s={s} />
        {s.entries.map((e, ei) => {
          const ex = store.exMap.get(e.exerciseId);
          return (
            <div key={ei} className="card col gap-6" style={{ padding: 12 }}>
              <button className="row-main tap" style={{ paddingBottom: 6 }} onClick={() => ex && nav.push({ name: 'exercise', id: e.exerciseId })}>
                <Lead icon="dumbbell" tone="exercise" photo={ex?.photo} />
                <span className="row-text"><span className="body-m-strong ellipsis">{e.name}</span><span className="row-sub">{e.sets.length} set{e.sets.length === 1 ? '' : 's'}</span></span>
                {ex && <Icon name="chevron-right" size={18} className="chev" />}
              </button>
              {e.sets.map((st, si) => (
                <button key={si} className="set-row tap" style={{ background: 'var(--bg-raised)' }} onClick={() => setEdit({ e: ei, s: si })}>
                  <span className="set-dot next" style={{ background: 'var(--bg-surface)' }}>{si + 1}</span><span className="data-m grow">{setText(ex, st.w, st.r)}</span><Icon name="edit" size={16} className="chev" />
                </button>
              ))}
            </div>
          );
        })}
        {s.notes && <div className="card body-s t-secondary">{s.notes}</div>}
      </div>
      <div className="footer"><Button block glow icon="repeat" onClick={repeat}>Repeat this training</Button></div>
      {menu && <ActionSheet onClose={() => setMenu(false)} actions={[
        { label: 'Rename', icon: 'edit', onClick: () => setRename(true) },
        { label: 'Delete training', icon: 'x', danger: true, onClick: () => setDel(true) },
      ]} />}
      {rename && <RenameSheet value={s.name} onClose={() => setRename(false)} onSave={(name) => save({ ...s, name })} />}
      {del && <Confirm title="Delete this training?" text="It will be removed from your history and statistics." onClose={() => setDel(false)} onConfirm={() => { store.remove('session', id); store.toast('Training deleted'); nav.pop(); }} />}
      {edit && s.entries[edit.e]?.sets[edit.s] && (
        <SetEditSheet set={s.entries[edit.e].sets[edit.s]} index={edit.s} step={store.profile.weightStep} onClose={() => setEdit(null)}
          onChange={(p) => { if (p.done === false) return; save({ ...s, entries: s.entries.map((e, i) => (i !== edit.e ? e : { ...e, sets: e.sets.map((x, j) => (j === edit.s ? { ...x, ...p, done: true } : x)) })) }); }}
          onDelete={() => { const entries = s.entries.map((e, i) => (i !== edit.e ? e : { ...e, sets: e.sets.filter((_, j) => j !== edit.s) })).filter((e) => e.sets.length); save({ ...s, entries }); setEdit(null); }} />
      )}
    </>
  );
}

function RenameSheet({ value, onClose, onSave }: { value: string; onClose: () => void; onSave: (v: string) => void }) {
  const [v, setV] = useState(value);
  return (
    <Sheet onClose={onClose} title="Rename">
      <input className="input" autoFocus value={v} onChange={(e) => setV(e.target.value)} />
      <Button block disabled={!v.trim()} onClick={() => { onSave(v.trim()); onClose(); }}>Save</Button>
    </Sheet>
  );
}
