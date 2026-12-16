import { useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '../store';
import { useNav } from '../nav';
import { useStart } from '../lib/actions';
import { ActionSheet, BigStepper, Button, Confirm, ContextPill, Dialog, Emblem, Empty, Icon, IconBtn, MiniStepper, NavHeader, Sheet, useNow } from '../ui/kit';
import { ExercisePicker } from '../ui/Picker';
import { exerciseHistory, sessionRecords } from '../lib/stats';
import type { Plan, Session, SessionSet } from '../lib/types';
import { beep, clock, dur, fmtDate, nowIso, num, sessionDuration, sessionSets, sessionVolume, uid, vibrate } from '../lib/util';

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
      beeped.current = s.restUntil; beep(3); vibrate([200, 100, 200]);
      store.updateActive((x) => ({ ...x, restUntil: undefined }));
    }
  }, [restLeft, s?.restUntil, store]);

  if (!active || !s) {
    return <><div className="statusbar-space" /><NavHeader title="Training" onBack={() => nav.pop()} /><Empty ctx="training" title="No training running" text="Start a training from Home or Training." /></>;
  }

  const entry = s.entries[s.current];
  const setIdx = entry ? firstOpen(entry.sets) : -1;
  const curSet = entry && setIdx >= 0 ? entry.sets[setIdx] : null;
  const ex = entry ? store.exMap.get(entry.exerciseId) : undefined;
  const lastTime = entry ? exerciseHistory(entry.exerciseId, store.sessions)[0] : undefined;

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
      const restUntil = !finishedAll && x.rest > 0 ? new Date(Date.now() + x.rest * 1000).toISOString() : undefined;
      return { ...y, current, restUntil };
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

  const nextUp = (() => {
    if (!entry) return null;
    if (setIdx >= 0) return { label: `Set ${setIdx + 1} of ${entry.sets.length}`, set: entry.sets[setIdx], name: entry.name };
    return null;
  })();

  return (
    <>
      <div className="live-glow" />
      <div className="statusbar-space" />
      <div className="hdr">
        <IconBtn name="chevron-down" label="Minimise" onClick={() => nav.pop()} />
        <div className="hdr-mid"><span className="data-m">{clock(sessionDuration(s))}</span></div>
        <button className="btn ghost s" onClick={() => (sessionSets(s) ? setFinishAsk(true) : setDiscard(true))}>Finish</button>
      </div>

      {!s.entries.length ? (
        <div className="content">
          <div className="card col gap-8" style={{ marginTop: 24 }}>
            <span className="label-s t-accent">{s.name}</span>
            <div className="h2">No exercises yet</div>
            <div className="body-s t-secondary">You’re in a free training. Add an exercise to start logging sets.</div>
          </div>
          <Button block glow icon="plus" onClick={() => setPicker(true)}>Add exercise</Button>
        </div>
      ) : (
        <div className="content" style={{ paddingTop: 8 }}>
          <div className="col gap-8">
            <span className="label-s t-secondary">Exercise {s.current + 1} of {s.entries.length}</span>
            <div className="segbar">{s.entries.map((e, i) => <i key={i} className={firstOpen(e.sets) < 0 && e.sets.length ? 'on' : ''} style={i === s.current && firstOpen(e.sets) >= 0 ? { background: '#47d5aa80' } : undefined} />)}</div>
          </div>
          <button className="row gap-12 tap" style={{ textAlign: 'left' }} onClick={() => setSwitcher(true)}>
            <Emblem ctx="exercise" size={52} />
            <span className="grow col" style={{ minWidth: 0 }}>
              <span className="h2 ellipsis">{entry?.name}</span>
              <span className="body-s t-muted ellipsis">{ex ? `${ex.muscles[0]} · ${ex.equipment}` : ''}{lastTime ? ` · last ${num(lastTime.best.w, 2)} kg × ${lastTime.best.r}` : ''}</span>
            </span>
            <Icon name="chevron-down" size={20} style={{ color: 'var(--text-muted)' }} />
          </button>

          {resting ? (
            <div className="card lg col center gap-12" style={{ textAlign: 'center', padding: 20 }}>
              <span className="label-s t-muted">Rest</span>
              <span style={{ font: '700 64px/72px var(--f-mono)', color: 'var(--warning)', letterSpacing: '-0.02em' }}>{clock(restLeft + 0.99)}</span>
              <div className="bar-track" style={{ width: '100%' }}><i style={{ width: `${Math.max(0, Math.min(100, (restLeft / s.rest) * 100))}%`, background: 'var(--warning)' }} /></div>
              {nextUp?.set && <span className="body-s t-secondary">Next: {nextUp.label.toLowerCase()} · {num(nextUp.set.w, 2)} kg × {nextUp.set.r}</span>}
              <div className="row gap-8">
                <Button size="s" variant="secondary" onClick={() => upd((x) => ({ ...x, restUntil: new Date(Math.max(Date.now() + 1000, new Date(x.restUntil!).getTime() - 15000)).toISOString() }))}>−15 s</Button>
                <Button size="s" variant="secondary" onClick={() => upd((x) => ({ ...x, restUntil: new Date(new Date(x.restUntil!).getTime() + 15000).toISOString() }))}>+15 s</Button>
              </div>
            </div>
          ) : curSet ? (
            <div className="col gap-12">
              <span className="label-m t-accent">Set {setIdx + 1} of {entry!.sets.length}</span>
              <BigStepper kind="weight" label={ex?.type === 'bodyweight' ? 'Extra weight in kg' : 'Weight in kg'} value={curSet.w} step={store.profile.weightStep} onChange={(w) => setCur({ w })} />
              <BigStepper kind="reps" label={ex?.timed ? 'Seconds' : 'Reps'} value={curSet.r} step={ex?.timed ? 5 : 1} decimals={0} onChange={(r) => setCur({ r })} />
            </div>
          ) : (
            <div className="card col gap-8 center" style={{ textAlign: 'center' }}>
              <Icon name="check" size={28} style={{ color: 'var(--accent)' }} />
              <span className="body-m-strong">All sets done for {entry?.name}</span>
              <Button size="s" variant="secondary" icon="plus" onClick={addSet}>Add another set</Button>
            </div>
          )}

          <div className="col gap-8">
            {entry?.sets.map((st, j) => {
              const state = st.done ? 'done' : j === setIdx && !resting ? 'now' : 'next';
              return (
                <button key={j} className="set-row tap" style={{ textAlign: 'left' }} onClick={() => setEditSet(j)}>
                  <span className={`set-dot ${state}`}>{st.done ? <Icon name="check" size={14} /> : j + 1}</span>
                  <span className={`data-m grow ${st.done || state === 'now' ? '' : 't-muted'}`}>{num(st.w, 2)} kg × {st.r}</span>
                  {state === 'next' && j === setIdx && <span className="label-s t-warning">Up next</span>}
                </button>
              );
            })}
          </div>
          <div className="row between">
            <button className="row gap-8 body-s t-muted" onClick={() => setRestSheet(true)}><Icon name="timer" size={16} />{s.rest ? `${s.rest} s rest after each set` : 'No rest timer'}</button>
            <Button size="s" variant="secondary" icon="plus" onClick={addSet}>Add set</Button>
          </div>
        </div>
      )}

      {s.entries.length > 0 && (
        <div className="footer fade">
          {resting ? (
            <Button block glow icon="skip" onClick={() => upd((x) => ({ ...x, restUntil: undefined }))}>Skip rest</Button>
          ) : curSet ? (
            <>
              <Button variant="secondary" className="on-void" block icon="skip" onClick={skipSet}>Skip</Button>
              <Button block glow icon="check" onClick={complete}>Complete set</Button>
            </>
          ) : (
            <Button block glow icon="arrow-right" onClick={() => { const n = nextOpenEntry(s, s.current); if (n >= 0) upd((x) => ({ ...x, current: n })); else setAllDone(true); }}>Next exercise</Button>
          )}
        </div>
      )}

      {allDone && (
        <Dialog>
          <span className="set-dot done" style={{ width: 48, height: 48, borderRadius: 24, alignSelf: 'center' }}><Icon name="check" size={24} /></span>
          <div className="h2">All exercises done</div>
          <div className="body-m t-secondary">You finished all {s.entries.length} exercises. Save the training, or keep going with extra sets.</div>
          <Button block glow onClick={() => { setAllDone(false); finish(); }}>Finish training</Button>
          <Button block variant="secondary" onClick={() => setAllDone(false)}>Keep training</Button>
        </Dialog>
      )}
      {finishAsk && (
        <Dialog onClose={() => setFinishAsk(false)}>
          <div className="h2">Finish training?</div>
          <div className="body-m t-secondary">{sessionSets(s)} sets logged in {dur(sessionDuration(s))}. Sets you didn’t complete won’t be saved.</div>
          <Button block glow onClick={() => { setFinishAsk(false); finish(); }}>Finish & save</Button>
          <Button block variant="danger" onClick={() => { setFinishAsk(false); setDiscard(true); }}>Discard training</Button>
          <Button block variant="ghost" onClick={() => setFinishAsk(false)}>Keep training</Button>
        </Dialog>
      )}
      {discard && <Confirm title="Discard this training?" text="Nothing from this session will be saved." confirm="Discard" onClose={() => setDiscard(false)} onConfirm={() => { store.discardActive(); nav.reset(); }} />}
      {switcher && (
        <Sheet onClose={() => setSwitcher(false)} title={s.name}>
          <div className="list">
            {s.entries.map((e, i) => {
              const d = e.sets.filter((x) => x.done).length;
              return (
                <div key={i} className="list-row" style={{ background: i === s.current ? 'var(--accent-subtle)' : 'var(--bg-raised)', paddingRight: 8 }}>
                  <button className="row gap-12 grow" style={{ textAlign: 'left', minWidth: 0 }} onClick={() => { upd((x) => ({ ...x, current: i, restUntil: undefined })); setSwitcher(false); }}>
                    <span className={`set-dot ${d === e.sets.length && d ? 'done' : i === s.current ? 'now' : 'next'}`}>{d === e.sets.length && d ? <Icon name="check" size={14} /> : i + 1}</span>
                    <span className="grow col" style={{ minWidth: 0 }}><span className="body-m-strong ellipsis">{e.name}</span><span className="body-s t-muted">{d} of {e.sets.length} sets</span></span>
                  </button>
                  {d === 0 && s.entries.length > 1 && <button aria-label={`Remove ${e.name}`} style={{ padding: 8, color: 'var(--text-muted)' }} onClick={() => upd((x) => { const entries = x.entries.filter((_, j) => j !== i); return { ...x, entries, current: Math.min(x.current > i ? x.current - 1 : x.current, entries.length - 1) }; })}><Icon name="x" size={16} /></button>}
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
      {restSheet && (
        <Sheet onClose={() => setRestSheet(false)} title="Rest timer">
          <div className="card row between" style={{ background: 'var(--bg-raised)' }}><span className="body-m">Seconds after each set</span><MiniStepper value={s.rest} step={15} decimals={0} label="Rest seconds" onChange={(v) => upd((x) => ({ ...x, rest: v }))} /></div>
          <div className="row gap-8 wrap">{[0, 60, 90, 120, 180].map((v) => <button key={v} className={`chip ${s.rest === v ? 'on' : ''}`} onClick={() => upd((x) => ({ ...x, rest: v }))}>{v ? `${v} s` : 'Off'}</button>)}</div>
          <Button block onClick={() => setRestSheet(false)}>Done</Button>
        </Sheet>
      )}
    </>
  );
}

function SetEditSheet({ set, index, step, timed, onClose, onChange, onDelete }: { set: SessionSet; index: number; step: number; timed?: boolean; onClose: () => void; onChange: (p: Partial<SessionSet>) => void; onDelete: () => void }) {
  return (
    <Sheet onClose={onClose} title={`Set ${index + 1}`}>
      <BigStepper kind="weight" label="Weight in kg" value={set.w} step={step} onChange={(w) => onChange({ w })} />
      <BigStepper kind="reps" label={timed ? 'Seconds' : 'Reps'} value={set.r} step={timed ? 5 : 1} decimals={0} onChange={(r) => onChange({ r })} />
      <div className="row gap-8">
        {set.done ? <Button block variant="secondary" onClick={() => { onChange({ done: false, at: undefined }); onClose(); }}>Mark as not done</Button> : <Button block variant="secondary" onClick={() => { onChange({ done: true, at: nowIso() }); onClose(); }}>Mark as done</Button>}
        <Button variant="danger" onClick={onDelete}>Delete</Button>
      </div>
      <Button block onClick={onClose}>Done</Button>
    </Sheet>
  );
}

export function Summary({ id }: { id: string }) {
  const store = useStore();
  const nav = useNav();
  const sess = store.sessions.find((x) => x.id === id);
  const recs = useMemo(() => (sess ? sessionRecords(sess, store.sessions, store.exMap) : []), [sess, store.sessions, store.exMap]);
  if (!sess) return null;
  const s = sess.data;
  const savePlan = () => {
    const pid = uid('p-');
    const plan: Plan = { name: s.name === 'Free training' ? `Training ${fmtDate(s.startedAt)}` : s.name, description: '', days: [], rest: s.rest, items: s.entries.map((e) => ({ exerciseId: e.exerciseId, sets: e.sets.map(({ w, r }) => ({ w, r })) })), createdAt: nowIso() };
    store.save('plan', pid, plan); store.save('session', id, { ...s, planId: pid }); store.toast('Saved as a training plan');
  };
  return (
    <>
      <div className="band training" />
      <div className="statusbar-space" />
      <NavHeader title="Training summary" pill={<ContextPill ctx="training" label="Session saved" icon="check" />} onBack={() => nav.reset()} backIcon="x" />
      <div className="content with-footer">
        <div className="col center gap-8" style={{ textAlign: 'center', padding: '8px 0' }}>
          <span className="emblem" style={{ width: 64, height: 64, borderRadius: 32, background: 'var(--orchid-subtle)', color: 'var(--orchid)' }}><Icon name="trophy" size={30} /></span>
          <div className="display-l">{s.name}</div>
          <div className="body-s t-muted">{fmtDate(s.startedAt)} · {new Date(s.startedAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}–{s.endedAt && new Date(s.endedAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</div>
        </div>
        <div className="row gap-8" style={{ alignItems: 'stretch' }}>
          <div className="card grow col gap-8"><span className="label-s t-secondary">Duration</span><span className="data-l">{clock(sessionDuration(s))}</span></div>
          <div className="card grow col gap-8"><span className="label-s t-secondary">Volume kg</span><span className="data-l">{num(sessionVolume(s), 0)}</span></div>
          <div className="card grow col gap-8" style={{ flex: 0.7 }}><span className="label-s t-secondary">Sets</span><span className="data-l">{sessionSets(s)}</span></div>
        </div>
        {recs.map((r) => (
          <div key={r.exerciseId} className="card row gap-12" style={{ background: 'var(--orchid-subtle)' }}>
            <span className="emblem" style={{ width: 40, height: 40, background: '#bd77d140', color: 'var(--orchid)' }}><Icon name="trophy" size={20} /></span>
            <span className="grow col"><span className="body-m-strong">New record</span><span className="body-s t-secondary">{r.name} · {r.text}</span></span>
            <span className="data-m t-orchid">{r.delta}</span>
          </div>
        ))}
        <div className="sec-row"><span className="h3">Exercises</span></div>
        <div className="list">
          {s.entries.map((e, i) => {
            const prev = exerciseHistory(e.exerciseId, store.sessions.filter((x) => x.data.startedAt < s.startedAt))[0];
            const best = e.sets.reduce((a, x) => (x.w > a.w ? x : a), e.sets[0]);
            const diff = prev ? Math.round((best.w - prev.best.w) * 100) / 100 : null;
            return (
              <div key={i} className="list-row">
                <span className="lead exercise"><Icon name="dumbbell" size={20} /></span>
                <span className="grow col" style={{ minWidth: 0 }}><span className="body-m-strong ellipsis">{e.name}</span><span className="body-s t-muted ellipsis">{e.sets.length} sets · {e.sets.map((x) => `${num(x.w, 2)}×${x.r}`).join(', ')}</span></span>
                {diff !== null && diff !== 0 && <span className={`tag ${diff > 0 ? 'mint' : 'danger'}`}>{diff > 0 ? '+' : ''}{diff} kg</span>}
              </div>
            );
          })}
        </div>
        {!s.planId && <Button variant="secondary" block icon="clipboard" onClick={savePlan}>Save as training plan</Button>}
      </div>
      <div className="footer fade"><Button block glow onClick={() => nav.reset('home')}>Done</Button></div>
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
  if (!sess) return <><div className="statusbar-space" /><NavHeader title="Training" onBack={nav.pop} /><Empty ctx="training" title="This training was deleted" /></>;
  const s = sess.data;
  const save = (ns: Session) => store.save('session', id, ns);
  const repeat = () => {
    if (store.active) { store.toast('Finish your current training first'); return; }
    const entries = s.entries.map((e) => entryFor(e.exerciseId, e.sets.map(({ w, r }) => ({ w, r })))).filter(Boolean) as Session['entries'];
    store.startSession({ planId: s.planId, name: s.name, entries, rest: s.rest }); nav.push({ name: 'live' });
  };
  return (
    <>
      <div className="band training" />
      <div className="statusbar-space" />
      <NavHeader title={s.name} pill={<ContextPill ctx="training" label={fmtDate(s.startedAt)} icon="calendar" />} onBack={nav.pop} right={<IconBtn name="more" label="More" onClick={() => setMenu(true)} />} />
      <div className="content with-footer">
        <div className="row gap-8" style={{ alignItems: 'stretch' }}>
          <div className="card grow col gap-8"><span className="label-s t-secondary">Duration</span><span className="data-l">{clock(sessionDuration(s))}</span></div>
          <div className="card grow col gap-8"><span className="label-s t-secondary">Volume kg</span><span className="data-l">{num(sessionVolume(s), 0)}</span></div>
          <div className="card grow col gap-8" style={{ flex: 0.7 }}><span className="label-s t-secondary">Sets</span><span className="data-l">{sessionSets(s)}</span></div>
        </div>
        {s.entries.map((e, ei) => (
          <div key={ei} className="card col gap-12">
            <button className="row gap-12" style={{ textAlign: 'left' }} onClick={() => store.exMap.get(e.exerciseId) && nav.push({ name: 'exercise', id: e.exerciseId })}>
              <span className="lead exercise" style={{ width: 36, height: 36, borderRadius: 18, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="dumbbell" size={18} /></span>
              <span className="body-m-strong grow">{e.name}</span>
            </button>
            {e.sets.map((st, si) => (
              <button key={si} className="row gap-12" style={{ padding: '4px 0' }} onClick={() => setEdit({ e: ei, s: si })}>
                <span className="set-dot next">{si + 1}</span><span className="data-m grow" style={{ textAlign: 'left' }}>{num(st.w, 2)} kg × {st.r}</span><Icon name="edit" size={16} style={{ color: 'var(--text-muted)' }} />
              </button>
            ))}
          </div>
        ))}
        {s.notes && <div className="card body-s t-secondary">{s.notes}</div>}
      </div>
      <div className="footer fade"><Button block glow icon="repeat" onClick={repeat}>Repeat this training</Button></div>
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
