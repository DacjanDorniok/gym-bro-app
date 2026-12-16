import { useMemo, useState } from 'react';
import { useStore } from '../store';
import { useNav } from '../nav';
import { useStart } from '../lib/actions';
import { ActionSheet, Button, Confirm, ContextPill, Emblem, Empty, Icon, IconBtn, LargeHeader, LineChart, MiniStepper, NavHeader, Sheet, Toggle } from '../ui/kit';
import { exerciseHistory } from '../lib/stats';
import { EQUIPMENT, MUSCLES, type Exercise } from '../lib/types';
import { fmtDate, fmtShort, nowIso, num, uid } from '../lib/util';

export function Exercises() {
  const { exercises, sessions } = useStore();
  const nav = useNav();
  const { q, muscle } = nav.exFilter;
  const setQ = (v: string) => nav.setExFilter({ q: v, muscle });
  const setMuscle = (v: string) => nav.setExFilter({ q, muscle: v });
  const filtered = useMemo(() => exercises.filter((e) => (muscle === 'All' || e.data.muscles.includes(muscle)) && e.data.name.toLowerCase().includes(q.trim().toLowerCase())), [exercises, q, muscle]);
  const recent = useMemo(() => {
    const ids: string[] = [];
    for (const s of sessions) for (const e of s.data.entries) if (!ids.includes(e.exerciseId)) ids.push(e.exerciseId);
    return ids.slice(0, 4).map((id) => exercises.find((e) => e.id === id)).filter(Boolean) as typeof exercises;
  }, [sessions, exercises]);
  const lastBy = useMemo(() => {
    const m = new Map<string, string>();
    for (const s of sessions) for (const e of s.data.entries) if (!m.has(e.exerciseId)) { const b = e.sets.reduce((a, x) => (x.w > a.w ? x : a), e.sets[0]); if (b) m.set(e.exerciseId, `last ${num(b.w, 2)} kg × ${b.r}`); }
    return m;
  }, [sessions]);
  const browsing = !q && muscle === 'All';

  const row = (e: (typeof exercises)[number]) => (
    <button key={e.id} className="list-row tap" onClick={() => nav.push({ name: 'exercise', id: e.id })}>
      <span className="lead exercise"><Icon name="dumbbell" size={20} /></span>
      <span className="grow col" style={{ minWidth: 0 }}>
        <span className="body-m-strong ellipsis">{e.data.name}</span>
        <span className="body-s t-muted ellipsis">{e.data.muscles[0]} · {lastBy.get(e.id) || e.data.equipment}</span>
      </span>
      <Icon name="chevron-right" size={18} style={{ color: 'var(--text-muted)' }} />
    </button>
  );

  return (
    <>
      <div className="band exercise" />
      <div className="statusbar-space" />
      <LargeHeader ctx="exercise" title="Exercises" right={<IconBtn name="plus" accent label="New exercise" onClick={() => nav.push({ name: 'exerciseEdit' })} />} />
      <div className="content with-nav">
        <label className="search">
          <Icon name="search" size={20} />
          <input placeholder={`Search ${exercises.length} exercises`} value={q} onChange={(e) => setQ(e.target.value)} enterKeyHint="search" />
          {q && <button aria-label="Clear search" onClick={() => setQ('')}><Icon name="x" size={18} /></button>}
        </label>
        <div className="chips">
          {['All', ...MUSCLES].map((m) => <button key={m} className={`chip ${muscle === m ? 'on' : ''}`} onClick={() => setMuscle(m)}>{m}</button>)}
        </div>
        {browsing && recent.length > 0 && (
          <>
            <div className="sec-row"><span className="h3">Recent</span></div>
            <div className="list">{recent.map(row)}</div>
          </>
        )}
        <div className="sec-row"><span className="h3">{browsing ? 'All exercises' : `${filtered.length} result${filtered.length === 1 ? '' : 's'}`}</span></div>
        <div className="list">
          {filtered.map(row)}
          {q && (
            <button className="list-row tap" onClick={() => nav.push({ name: 'exerciseEdit' })} style={{ border: '1px dashed var(--border-default)', background: 'transparent' }}>
              <span className="lead training"><Icon name="plus" size={20} /></span>
              <span className="grow col"><span className="body-m-strong">Create “{q}”</span><span className="body-s t-muted">Add it as a new exercise</span></span>
            </button>
          )}
        </div>
        {!filtered.length && !q && <Empty ctx="exercise" title="Nothing here yet" text="No exercises for this muscle group." />}
      </div>
    </>
  );
}

export function ExerciseDetail({ id }: { id: string }) {
  const store = useStore();
  const nav = useNav();
  const { startExercise } = useStart();
  const [menu, setMenu] = useState(false);
  const [del, setDel] = useState(false);
  const [addSheet, setAddSheet] = useState(false);
  const [range, setRange] = useState<'3M' | '1Y' | 'All'>('3M');
  const ex = store.exMap.get(id);
  const hist = useMemo(() => exerciseHistory(id, store.sessions), [id, store.sessions]);
  if (!ex) return <><div className="statusbar-space" /><NavHeader title="Exercise" onBack={nav.pop} /><Empty ctx="exercise" title="This exercise was deleted" /></>;
  const bw = ex.type === 'bodyweight';
  const best = hist.reduce<null | { w: number; r: number }>((a, h) => (!a || h.best.w > a.w || (h.best.w === a.w && h.best.r > a.r) ? h.best : a), null);
  const maxReps = hist.length ? Math.max(...hist.flatMap((h) => h.sets.map((s) => s.r))) : 0;
  const est = hist.length ? Math.max(...hist.map((h) => h.e1rm)) : 0;
  const cutoff = range === 'All' ? 0 : Date.now() - (range === '3M' ? 90 : 365) * 86400000;
  const pts = [...hist].reverse().filter((h) => new Date(h.date).getTime() >= cutoff).map((h) => ({ x: new Date(h.date).getTime(), y: bw ? Math.max(...h.sets.map((s) => s.r)) : h.best.w, label: fmtShort(h.date) }));
  // which history items set a new best at the time
  const prIds = new Set<string>(); let run = -1;
  for (const h of [...hist].reverse()) { const v = bw ? Math.max(...h.sets.map((s) => s.r)) : h.best.w; if (run >= 0 && v > run) prIds.add(h.sessionId); run = Math.max(run, v); }

  return (
    <>
      <div className="band exercise" />
      <div className="statusbar-space" />
      <NavHeader title={ex.name} pill={<ContextPill ctx="exercise" label="Exercise" />} onBack={nav.pop} right={<IconBtn name="more" label="More" onClick={() => setMenu(true)} />} />
      <div className="content with-footer">
        <div className="row gap-16">
          <Emblem ctx="exercise" size={56} />
          <div className="grow col gap-8" style={{ minWidth: 0 }}>
            <div className="h1">{ex.name}</div>
            <div className="row gap-4 wrap">{ex.muscles.map((m) => <span key={m} className="tag">{m}</span>)}<span className="tag">{ex.equipment}</span>{ex.timed && <span className="tag volt">Timed</span>}</div>
          </div>
        </div>
        <div className="row gap-8" style={{ alignItems: 'stretch' }}>
          <Tile label={bw ? 'Best reps' : 'Best set'} value={bw ? String(maxReps || '–') : best ? num(best.w, 2) : '–'} unit={bw ? '' : best ? `kg × ${best.r}` : ''} />
          {!bw && <Tile label="Est. 1RM" value={est ? num(est, 0) : '–'} unit={est ? 'kg' : ''} />}
          <Tile label="Sessions" value={String(hist.length)} />
        </div>
        <div className="card col gap-16">
          <div className="row between"><span className="body-m-strong">{bw ? 'Reps progress' : 'Weight progress'}</span>
            <div className="row gap-4">{(['3M', '1Y', 'All'] as const).map((r) => <button key={r} className={`tag ${range === r ? 'mint' : ''}`} onClick={() => setRange(r)}>{r}</button>)}</div>
          </div>
          <LineChart points={pts} unit={bw ? '' : ' kg'} color="var(--ctx-exercise)" />
        </div>
        {ex.notes && <div className="card body-s t-secondary"><b className="t-primary">Notes</b><br />{ex.notes}</div>}
        <div className="sec-row"><span className="h3">History</span>{hist.length > 0 && <span className="label-s t-muted">{hist.length} sessions</span>}</div>
        {hist.length ? (
          <div className="list">
            {hist.slice(0, 12).map((h) => (
              <button key={h.sessionId} className="list-row tap" onClick={() => nav.push({ name: 'sessionDetail', id: h.sessionId })}>
                <span className="lead"><Icon name="calendar" size={18} /></span>
                <span className="grow col" style={{ minWidth: 0 }}>
                  <span className="body-m-strong">{fmtDate(h.date)}</span>
                  <span className="body-s t-muted ellipsis">{h.sets.length} sets · {bw ? h.sets.map((s) => s.r).join(', ') + ' reps' : `${num(h.best.w, 2)} kg × ${h.sets.map((s) => s.r).join(', ')}`}</span>
                </span>
                {prIds.has(h.sessionId) && <span className="tag orchid">PR</span>}
                <Icon name="chevron-right" size={18} style={{ color: 'var(--text-muted)' }} />
              </button>
            ))}
          </div>
        ) : <div className="card body-s t-muted">No sessions yet. Start this exercise or add it to a training.</div>}
      </div>
      <div className="footer fade">
        <Button variant="secondary" block onClick={() => setAddSheet(true)}>Add to training</Button>
        <Button block glow icon="play" onClick={() => startExercise(id)}>Start</Button>
      </div>
      {menu && <ActionSheet onClose={() => setMenu(false)} title={ex.name} actions={[
        { label: 'Edit exercise', icon: 'edit', onClick: () => nav.push({ name: 'exerciseEdit', id }) },
        { label: 'Delete exercise', icon: 'x', danger: true, sub: 'Past sessions keep their data', onClick: () => setDel(true) },
      ]} />}
      {del && <Confirm title={`Delete ${ex.name}?`} text="It will be removed from the library. Your history keeps the sets you logged." onClose={() => setDel(false)} onConfirm={() => { store.remove('exercise', id); store.toast('Exercise deleted'); nav.pop(); }} />}
      {addSheet && <AddToTrainingSheet exerciseId={id} onClose={() => setAddSheet(false)} />}
    </>
  );
}

function Tile({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <div className="card grow col gap-8" style={{ minWidth: 0, padding: 16 }}>
      <span className="label-s t-secondary">{label}</span>
      <span className="row gap-4" style={{ alignItems: 'baseline', flexWrap: 'wrap' }}><span className="data-l">{value}</span>{unit && <span className="label-s t-muted">{unit}</span>}</span>
    </div>
  );
}

export function AddToTrainingSheet({ exerciseId, onClose }: { exerciseId: string; onClose: () => void }) {
  const store = useStore();
  const nav = useNav();
  const ex = store.exMap.get(exerciseId);
  const add = (pid: string) => {
    const p = store.plans.find((x) => x.id === pid); if (!p || !ex) return;
    store.save('plan', pid, { ...p.data, items: [...p.data.items, { exerciseId, sets: ex.defaultSets.map((s) => ({ ...s })) }] });
    store.toast(`Added to ${p.data.name}`); onClose();
  };
  return (
    <Sheet onClose={onClose} title="Add to training">
      <div className="list">
        {store.plans.map((p) => {
          const has = p.data.items.some((i) => i.exerciseId === exerciseId);
          return (
            <button key={p.id} className="list-row tap" style={{ background: 'var(--bg-raised)' }} onClick={() => add(p.id)}>
              <span className="lead training" style={{ background: 'var(--ctx-training-subtle)' }}><Icon name="clipboard" size={20} /></span>
              <span className="grow col"><span className="body-m-strong">{p.data.name}</span><span className="body-s t-muted">{p.data.items.length} exercises{has ? ' · already included' : ''}</span></span>
              <Icon name="plus" size={20} style={{ color: 'var(--accent)' }} />
            </button>
          );
        })}
        <button className="list-row tap" style={{ border: '1px dashed var(--border-default)', background: 'transparent' }} onClick={() => { onClose(); nav.push({ name: 'planEdit', addExerciseId: exerciseId }); }}>
          <span className="lead training"><Icon name="plus" size={20} /></span>
          <span className="grow col"><span className="body-m-strong">New training</span><span className="body-s t-muted">Start a new plan with {ex?.name}</span></span>
        </button>
      </div>
    </Sheet>
  );
}

export function ExerciseEdit({ id }: { id?: string }) {
  const store = useStore();
  const nav = useNav();
  const { startExercise } = useStart();
  const existing = id ? store.exMap.get(id) : undefined;
  const [ex, setEx] = useState<Exercise>(() => existing || { name: nav.exFilter.q ? nav.exFilter.q[0].toUpperCase() + nav.exFilter.q.slice(1) : '', muscles: [], equipment: 'Dumbbells', type: 'weight', timed: false, defaultSets: [{ w: 10, r: 10 }, { w: 10, r: 10 }, { w: 10, r: 10 }], custom: true, createdAt: nowIso() });
  const [err, setErr] = useState('');
  const [saved, setSaved] = useState<string | null>(null);
  const set = (p: Partial<Exercise>) => setEx((x) => ({ ...x, ...p }));
  const first = ex.defaultSets[0] || { w: 0, r: 10 };
  const setDefaults = (n: number, w: number, r: number) => set({ defaultSets: Array.from({ length: Math.max(1, n) }, () => ({ w, r })) });
  const save = () => {
    if (!ex.name.trim()) return setErr('Give the exercise a name.');
    if (!ex.muscles.length) return setErr('Pick at least one muscle group.');
    const dupe = store.exercises.find((e) => e.id !== id && e.data.name.toLowerCase() === ex.name.trim().toLowerCase());
    if (dupe) return setErr('You already have an exercise with this name.');
    const eid = id || uid('ex-');
    store.save('exercise', eid, { ...ex, name: ex.name.trim() });
    if (id) { store.toast('Exercise saved'); nav.pop(); } else setSaved(eid);
  };
  return (
    <>
      <div className="band exercise" />
      <div className="statusbar-space" />
      <NavHeader title={id ? 'Edit exercise' : 'New exercise'} pill={<ContextPill ctx="exercise" label="Exercise" />} onBack={nav.pop} backIcon="x" right={<button className="link" style={{ width: 40, textAlign: 'right', fontWeight: 600 }} onClick={save}>Save</button>} />
      <div className="content with-footer">
        {err && <div className="error-box">{err}</div>}
        <label className="field"><span>Name</span><input className="input" placeholder="e.g. Cable fly" value={ex.name} onChange={(e) => { set({ name: e.target.value }); setErr(''); }} /></label>
        <div className="field"><span>Type</span>
          <div className="seg"><button className={ex.type === 'weight' ? 'on' : ''} onClick={() => set({ type: 'weight' })}>Free weight</button><button className={ex.type === 'bodyweight' ? 'on' : ''} onClick={() => set({ type: 'bodyweight', equipment: 'Body weight' })}>Body weight</button></div>
        </div>
        <div className="card row between">
          <span className="col"><span className="body-m">Timed exercise</span><span className="body-s t-muted">For holds like planks, or cardio</span></span>
          <Toggle on={ex.timed} label="Timed exercise" onChange={(v) => set({ timed: v })} />
        </div>
        <div className="field"><span>Muscle groups <span className="t-muted">· first one is the main</span></span>
          <div className="row gap-8 wrap">{MUSCLES.map((m) => <button key={m} className={`chip ${ex.muscles.includes(m) ? 'on' : ''}`} onClick={() => { set({ muscles: ex.muscles.includes(m) ? ex.muscles.filter((x) => x !== m) : [...ex.muscles, m] }); setErr(''); }}>{m}</button>)}</div>
        </div>
        <div className="field"><span>Equipment</span>
          <div className="row gap-8 wrap">{EQUIPMENT.map((m) => <button key={m} className={`chip ${ex.equipment === m ? 'on' : ''}`} onClick={() => set({ equipment: m })}>{m}</button>)}</div>
        </div>
        <div className="field"><span>Default sets</span>
          <div className="card col gap-12">
            <div className="row between"><span className="body-m">Sets</span><MiniStepper value={ex.defaultSets.length} step={1} decimals={0} label="Sets" onChange={(n) => setDefaults(n, first.w, first.r)} /></div>
            <div className="row between"><span className="body-m">{ex.type === 'bodyweight' ? 'Extra weight (kg)' : 'Weight (kg)'}</span><MiniStepper value={first.w} step={store.profile.weightStep} label="Weight" onChange={(w) => setDefaults(ex.defaultSets.length, w, first.r)} /></div>
            <div className="row between"><span className="body-m">{ex.timed ? 'Seconds' : 'Reps'}</span><MiniStepper value={first.r} step={ex.timed ? 5 : 1} decimals={0} label="Reps" onChange={(r) => setDefaults(ex.defaultSets.length, first.w, r)} /></div>
          </div>
        </div>
        <label className="field"><span>Notes</span><textarea className="input" placeholder="Optional: seat height, grip, cues…" value={ex.notes || ''} onChange={(e) => set({ notes: e.target.value })} /></label>
      </div>
      <div className="footer fade"><Button block glow onClick={save}>{id ? 'Save changes' : 'Save exercise'}</Button></div>
      {saved && (
        <Sheet onClose={() => { setSaved(null); nav.replace({ name: 'exercise', id: saved }); }}>
          <div className="row gap-12"><span className="set-dot done" style={{ width: 40, height: 40, borderRadius: 20 }}><Icon name="check" size={20} /></span><div className="col"><span className="h3">{ex.name} saved</span><span className="body-s t-muted">What do you want to do next?</span></div></div>
          <SavedOptions id={saved} onStart={() => { nav.pop(); startExercise(saved); }} onDone={() => { setSaved(null); nav.replace({ name: 'exercise', id: saved }); }} />
        </Sheet>
      )}
    </>
  );
}

function SavedOptions({ id, onStart, onDone }: { id: string; onStart: () => void; onDone: () => void }) {
  const [add, setAdd] = useState(false);
  if (add) return <AddToTrainingSheet exerciseId={id} onClose={onDone} />;
  const opts = [
    { label: 'Add to an existing training', sub: 'Pick a training to add it to', icon: 'clipboard' as const, on: () => setAdd(true) },
    { label: 'Start an individual training', sub: 'Train just this exercise now', icon: 'play' as const, on: onStart },
    { label: 'Just save it', sub: 'Find it later in your library', icon: 'check' as const, on: onDone },
  ];
  return (
    <div className="list">
      {opts.map((o) => (
        <button key={o.label} className="list-row tap" style={{ background: 'var(--bg-raised)' }} onClick={o.on}>
          <span className="lead" style={{ background: 'var(--bg-surface)' }}><Icon name={o.icon} size={18} /></span>
          <span className="grow col"><span className="body-m-strong">{o.label}</span><span className="body-s t-muted">{o.sub}</span></span>
          <Icon name="chevron-right" size={18} style={{ color: 'var(--text-muted)' }} />
        </button>
      ))}
    </div>
  );
}
