import { useMemo, useRef, useState } from 'react';
import { useStore } from '../store';
import { useNav } from '../nav';
import { useStart } from '../lib/actions';
import { ActionSheet, Button, Confirm, ContextPill, Emblem, Empty, Icon, IconBtn, LargeHeader, Lead, LineChart, NavHeader, Row, SearchField, Section, Seg, SetsEditor, Sheet, Stat, Toggle } from '../ui/kit';
import { FilterSheet } from '../ui/FilterSheet';
import { countLabel, daysLabel, newItem } from './Trainings';
import { exerciseHistory, personalRecords, todaysPlan, type ExHistoryItem } from '../lib/stats';
import { photoToDataUrl } from '../lib/photo';
import { EQUIPMENT, MUSCLES, MUSCLE_FILTERS, type Exercise, type Plan } from '../lib/types';
import { fmtDate, fmtShort, nowIso, num, relDay, setText, uid } from '../lib/util';

type Ent = { id: string; data: Exercise };
export function matches(e: Ent, q: string, group: string, equipment: string[] = []) {
  const g = MUSCLE_FILTERS.find((x) => x.label === group);
  return (!g || e.data.muscles.some((m) => g.muscles.includes(m))) && (!equipment.length || equipment.includes(e.data.equipment)) && e.data.name.toLowerCase().includes(q.trim().toLowerCase());
}
export function GroupChips({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return <div className="chips">{['All', ...MUSCLE_FILTERS.map((g) => g.label)].map((m) => <button key={m} className={`chip ${value === m ? 'on' : ''}`} aria-pressed={value === m} onClick={() => onChange(m)}>{m}</button>)}</div>;
}

export function Exercises() {
  const { exercises, sessions } = useStore();
  const nav = useNav();
  const { q, group, equipment } = nav.exFilter;
  const [filter, setFilter] = useState(false);
  const [all, setAll] = useState(false);
  const last = useMemo(() => {
    const m = new Map<string, { w: number; r: number }>();
    for (const s of sessions) for (const e of s.data.entries) if (!m.has(e.exerciseId)) { const b = e.sets.reduce((a, x) => (x.w > a.w ? x : a), e.sets[0]); if (b) m.set(e.exerciseId, b); }
    return m;
  }, [sessions]);
  const recent = useMemo(() => [...last.keys()].map((id) => exercises.find((e) => e.id === id)).filter(Boolean).slice(0, 3) as Ent[], [last, exercises]);
  const added = useMemo(() => exercises.filter((e) => e.data.custom).sort((a, b) => (a.data.createdAt < b.data.createdAt ? 1 : -1)).slice(0, 2), [exercises]);
  const filtered = useMemo(() => exercises.filter((e) => matches(e, q, group, equipment)), [exercises, q, group, equipment]);
  const searching = !!q || group !== 'All' || equipment.length > 0;

  const sub = (e: Ent, prefix = '') => {
    const l = last.get(e.id); const d = e.data;
    if (!l) return `${d.muscles[0]} · ${d.timed ? `timed · ${d.defaultSets[0]?.r ?? 0} s` : d.equipment.toLowerCase()}`;
    if (d.type === 'bodyweight' && !d.timed) return `${d.muscles[0]} · body weight${l.w ? ` + ${num(l.w, 2)} kg` : ` × ${l.r}`}`;
    return `${d.muscles[0]} · ${prefix}${setText(d, l.w, l.r)}`;
  };
  const row = (e: Ent, text: string) => <Row key={e.id} lead={<Lead icon="dumbbell" tone="exercise" photo={e.data.photo} />} title={e.data.name} sub={text} chevron onClick={() => nav.push({ name: 'exercise', id: e.id })} />;
  const showAll = all || !recent.length;

  return (
    <>
      <div className="band exercise" />
      <div className="statusbar-space" />
      <LargeHeader ctx="exercise" title="Exercises" right={<IconBtn name="plus" accent label="New exercise" onClick={() => nav.push({ name: 'exerciseEdit' })} />} />
      <div className="content with-nav">
        <SearchField placeholder={`Search ${exercises.length} exercises`} value={q} onChange={(v) => nav.setExFilter({ q: v })} onFilter={() => setFilter(true)} filtered={equipment.length > 0} />
        <GroupChips value={group} onChange={(g) => nav.setExFilter({ group: g })} />
        {searching ? (
          <>
            <div className="label-s t-muted" aria-live="polite">{filtered.length} result{filtered.length === 1 ? '' : 's'}{q ? ` for “${q.trim()}”` : group !== 'All' ? ` in ${group}` : ''}</div>
            <div className="col gap-16">
              {filtered.length > 0 && <div className="list">{filtered.map((e) => row(e, sub(e)))}</div>}
              {q.trim() && <Row className="outline" lead={<Lead icon="plus" tone="training" />} title={`Create “${q.trim()}”`} sub="Add it as a new exercise" chevron onClick={() => nav.push({ name: 'exerciseEdit' })} />}
              {!filtered.length && !q && <Empty ctx="exercise" title="Nothing here yet" text="No exercises match this filter." />}
            </div>
          </>
        ) : (
          <>
            {recent.length > 0 && (
              <>
                <Section title="Recent" right={<button className="link" onClick={() => setAll(!all)}>{all ? 'Show less' : 'See all'}</button>} />
                <div className="list">{recent.map((e) => row(e, sub(e, 'last ')))}</div>
              </>
            )}
            {added.length > 0 && (
              <>
                <Section title="Recently added" />
                <div className="list">{added.map((e) => row(e, `${e.data.muscles[0]} · added ${relDay(e.data.createdAt).toLowerCase()}`))}</div>
              </>
            )}
            {showAll && (
              <>
                <Section title="All exercises" right={<span className="label-s t-accent">{exercises.length}</span>} />
                <div className="list">{exercises.map((e) => row(e, sub(e)))}</div>
              </>
            )}
          </>
        )}
      </div>
      {filter && <FilterSheet onClose={() => setFilter(false)} onClear={() => nav.setExFilter({ equipment: [], group: 'All' })} result={`Show ${countLabel(filtered.length)}`} groups={[{ label: 'Equipment', options: [...EQUIPMENT], value: equipment, multi: true, onChange: (v) => nav.setExFilter({ equipment: v }) }]} />}
    </>
  );
}

export function ExerciseDetail({ id }: { id: string }) {
  const store = useStore();
  const nav = useNav();
  const { startExercise } = useStart();
  const [menu, setMenu] = useState(false);
  const [del, setDel] = useState(false);
  const [all, setAll] = useState(false);
  const ex = store.exMap.get(id);
  const hist = useMemo(() => exerciseHistory(id, store.sessions), [id, store.sessions]);
  if (!ex) return <><div className="statusbar-space" /><NavHeader title="Exercise" onBack={nav.pop} /><div className="content"><Empty ctx="exercise" title="This exercise was deleted" /></div></>;
  const reps = ex.type === 'bodyweight';
  const best = hist.reduce<null | { w: number; r: number }>((a, h) => (!a || h.best.w > a.w || (h.best.w === a.w && h.best.r > a.r) ? h.best : a), null);
  const maxReps = hist.length ? Math.max(...hist.flatMap((h) => h.sets.map((s) => s.r))) : 0;
  const est = hist.length ? Math.max(...hist.map((h) => h.e1rm)) : 0;
  const val = (h: ExHistoryItem) => (reps ? Math.max(...h.sets.map((s) => s.r)) : h.best.w);
  const inTime = hist.filter((h) => new Date(h.date).getTime() >= Date.now() - 90 * 86400000);
  const pts = [...(inTime.length > 1 ? inTime : hist)].reverse().map((h) => ({ x: new Date(h.date).getTime(), y: val(h), label: fmtShort(h.date) }));
  // history items that set a new best at the time
  const prs = new Set<string>(); let run = -1;
  for (const h of [...hist].reverse()) { const v = val(h); if (run >= 0 && v > run) prs.add(h.sessionId); run = Math.max(run, v); }
  const setsText = (h: ExHistoryItem) => {
    const n = `${h.sets.length} set${h.sets.length === 1 ? '' : 's'}`; const r = h.sets.map((s) => s.r); const same = r.every((x) => x === r[0]);
    const amount = `${same ? r[0] : r.join(', ')}${ex.timed ? ' s' : ''}`;
    return h.best.w ? `${n} · ${reps ? '+' : ''}${num(h.best.w, 2)} kg × ${amount}` : `${n} · ${amount}${ex.timed ? '' : ' reps'}`;
  };

  return (
    <>
      <div className="band exercise" />
      <div className="statusbar-space" />
      <NavHeader title={ex.name} onBack={nav.pop} right={<IconBtn name="more" label="More" onClick={() => setMenu(true)} />} />
      <div className="content with-footer">
        <div className="row" style={{ gap: 14 }}>
          <Emblem ctx="exercise" size={56} photo={ex.photo} />
          <div className="grow col gap-8">
            <h1 className="h1" style={{ margin: 0 }}>{ex.name}</h1>
            <div className="row gap-6 wrap">{ex.muscles.map((m) => <span key={m} className="tag">{m}</span>)}<span className="tag">{ex.equipment}</span>{ex.timed && <span className="tag volt">Timed</span>}</div>
          </div>
        </div>
        <div className="row stretch gap-8 fit-stats">
          <Stat label={reps ? (ex.timed ? 'Longest set' : 'Best reps') : 'Best set'} value={reps ? String(maxReps || '–') : best ? num(best.w, 2) : '–'} unit={reps ? (maxReps ? (ex.timed ? 's' : 'reps') : '') : best ? `kg × ${best.r}` : ''} />
          {!reps && !ex.timed && <Stat label="Est. 1RM" value={est ? num(est, 0) : '–'} unit={est ? 'kg' : ''} />}
          <Stat label="Sessions" value={String(hist.length)} />
        </div>
        <button className="card col gap-12" style={{ textAlign: 'left', cursor: hist.length ? undefined : 'default' }} disabled={!hist.length} onClick={() => nav.push({ name: 'exerciseProgress', id })} aria-label="Open progress and records">
          <div className="row between" style={{ width: '100%' }}><span className="body-m-strong">{reps ? (ex.timed ? 'Time progress' : 'Reps progress') : 'Weight progress'}</span><span className="label-s t-muted">Last 3 months</span></div>
          <div style={{ width: '100%', pointerEvents: 'none' }}><LineChart points={pts} unit={reps ? '' : ' kg'} /></div>
        </button>
        {ex.notes && <div className="card col gap-6"><span className="label-s t-muted">Notes</span><span className="body-s t-secondary" style={{ whiteSpace: 'pre-line' }}>{ex.notes}</span></div>}
        <Section title="History" right={hist.length > 3 && <button className="link" onClick={() => setAll(!all)}>{all ? 'Show less' : 'See all'}</button>} />
        {hist.length ? (
          <div className="list">
            {hist.slice(0, all ? undefined : 3).map((h) => <Row key={h.sessionId} lead={<Lead icon="calendar" />} title={fmtDate(h.date)} sub={setsText(h)} right={prs.has(h.sessionId) && <span className="tag orchid">PR</span>} chevron onClick={() => nav.push({ name: 'sessionDetail', id: h.sessionId })} />)}
          </div>
        ) : <div className="card body-s t-muted">No sessions yet. Start this exercise or add it to a training.</div>}
      </div>
      <div className="footer">
        <Button variant="secondary" block onClick={() => nav.push({ name: 'addToTraining', exerciseId: id })}>Add to training</Button>
        <Button block glow icon="play" onClick={() => startExercise(id)}>Start</Button>
      </div>
      {menu && <ActionSheet onClose={() => setMenu(false)} title={ex.name} actions={[
        { label: 'Edit exercise', icon: 'edit', onClick: () => nav.push({ name: 'exerciseEdit', id }) },
        { label: 'Delete exercise', icon: 'x', danger: true, sub: 'Past sessions keep their data', onClick: () => setDel(true) },
      ]} />}
      {del && <Confirm title={`Delete ${ex.name}?`} text="It will be removed from the library. Your history keeps the sets you logged." onClose={() => setDel(false)} onConfirm={() => { store.remove('exercise', id); store.toast('Exercise deleted'); nav.pop(); }} />}
    </>
  );
}

/** S6: long-term progress and all-time records of one exercise. */
export function ExerciseProgress({ id }: { id: string }) {
  const store = useStore();
  const nav = useNav();
  const [range, setRange] = useState<'1M' | '3M' | '1Y' | 'All'>('3M');
  const ex = store.exMap.get(id);
  const hist = useMemo(() => exerciseHistory(id, store.sessions), [id, store.sessions]);
  if (!ex) return null;
  const reps = ex.type === 'bodyweight';
  const val = (h: ExHistoryItem) => (reps ? Math.max(...h.sets.map((s) => s.r)) : h.best.w);
  const top = [...hist].reverse().reduce<ExHistoryItem | null>((a, h) => (!a || val(h) > val(a) || (!reps && h.best.w === a.best.w && h.best.r > a.best.r) ? h : a), null);
  const cutoff = range === 'All' ? 0 : Date.now() - { '1M': 30, '3M': 90, '1Y': 365 }[range] * 86400000;
  const pts = [...hist].reverse().filter((h) => new Date(h.date).getTime() >= cutoff).map((h) => ({ x: new Date(h.date).getTime(), y: val(h), label: fmtShort(h.date) }));
  return (
    <>
      <div className="band stats" />
      <div className="statusbar-space" />
      <NavHeader title={ex.name} pill={<ContextPill ctx="stats" label="Statistics" />} onBack={nav.pop} />
      <div className="content">
        {!top ? <Empty ctx="stats" title="No sessions yet" text="Log this exercise and its progress appears here." /> : (
          <>
            <div className="col gap-2">
              <span className="row gap-4" style={{ alignItems: 'baseline' }}><span style={{ font: '700 56px/60px var(--f-mono)', letterSpacing: '-.02em' }}>{num(val(top), 2)}</span><span className="label-m t-muted">{reps ? (ex.timed ? 's' : 'reps') : 'kg'}</span></span>
              <span className="label-s t-muted">Best set{reps ? '' : ` · ${top.best.r}${ex.timed ? ' s' : ' reps'}`} · {fmtShort(top.date)}</span>
            </div>
            <Seg label="Time range" value={range} onChange={setRange} options={(['1M', '3M', '1Y', 'All'] as const).map((r) => ({ id: r, label: r }))} />
            <div className="card" style={{ padding: 12 }}><LineChart key={range} points={pts} height={150} unit={reps ? '' : ' kg'} /></div>
            <Section title="Personal records" />
            <div className="list">{personalRecords(id, store.sessions, ex).map((r) => <Row key={r.label} lead={<Lead icon="trophy" tone="stats" />} title={r.label} sub={r.text} right={<span className="label-s t-muted">{fmtShort(r.date)}</span>} />)}</div>
          </>
        )}
      </div>
    </>
  );
}

/** E6: put an exercise into a training, for good or only for the next session. */
export function AddToTraining({ exerciseId }: { exerciseId: string }) {
  const store = useStore();
  const nav = useNav();
  const ex = store.exMap.get(exerciseId);
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState(false);
  const [show, setShow] = useState('All');
  const [scope, setScope] = useState<'session' | 'always'>('always');
  const list = store.plans.filter((p) => p.data.name.toLowerCase().includes(q.trim().toLowerCase()) && (show === 'All' || (show === 'Planned') === p.data.days.length > 0));
  const [picked, setPicked] = useState<string | undefined>(() => todaysPlan(store.plans)?.plan.id);
  const sel = list.find((p) => p.id === picked) || list[0];
  if (!ex) return null;
  const add = () => {
    if (!sel) return;
    const item = newItem(exerciseId, store); const plan = sel.data;
    const active = store.active?.data.planId === sel.id;
    if (scope === 'always') store.save<Plan>('plan', sel.id, { ...plan, items: [...plan.items, item] });
    if (active) store.updateActive((s) => ({ ...s, entries: [...s.entries, { exerciseId, name: ex.name, sets: item.sets.map((x) => ({ ...x, done: false })) }] }));
    else if (scope === 'session') store.save<Plan>('plan', sel.id, { ...plan, oneOff: [...(plan.oneOff || []), item] });
    store.toast(scope === 'session' ? `Added to ${active ? 'this' : 'the next'} ${plan.name} session` : `Added to ${plan.name}`);
    nav.pop();
  };
  return (
    <>
      <div className="band training" />
      <div className="statusbar-space" />
      <NavHeader title="Add to training" onBack={nav.pop} right={<IconBtn name="plus" label="New training with this exercise" onClick={() => nav.replace({ name: 'planEdit', addExerciseId: exerciseId })} />} />
      <div className="content with-footer">
        {store.plans.length ? (
          <>
            <SearchField placeholder="Search trainings" value={q} onChange={setQ} onFilter={() => setFilter(true)} filtered={show !== 'All'} />
            <div className="list" role="radiogroup" aria-label="Training">
              {list.map((p) => {
                const on = sel?.id === p.id; const has = p.data.items.some((i) => i.exerciseId === exerciseId);
                return <button key={p.id} role="radio" aria-checked={on} className={`list-row radio tap ${on ? 'on' : ''}`} onClick={() => setPicked(p.id)}><span className="radio-dot" /><span className="row-text"><span className="body-m-strong ellipsis">{p.data.name}</span><span className="row-sub ellipsis">{countLabel(p.data.items.length)} · {has ? 'already includes it' : daysLabel(p.data)}</span></span></button>;
              })}
              {!list.length && <Empty ctx="training" title="No trainings found" text="Try another name or filter." />}
            </div>
            <div className="field"><span>Apply to</span><Seg label="Apply to" value={scope} onChange={setScope} options={[{ id: 'session', label: 'This session only' }, { id: 'always', label: 'All future sessions' }]} /></div>
          </>
        ) : <Empty ctx="training" title="No trainings yet" text={`Create one and ${ex.name} is added to it.`} action={<div className="btns"><Button size="s" variant="secondary" icon="plus" onClick={() => nav.replace({ name: 'planEdit', addExerciseId: exerciseId })}>Create training</Button></div>} />}
      </div>
      {store.plans.length > 0 && <div className="footer"><Button block glow disabled={!sel} onClick={add}>{sel && sel.data.name.length < 20 ? `Add to ${sel.data.name}` : 'Add to training'}</Button></div>}
      {filter && <FilterSheet onClose={() => setFilter(false)} onClear={() => setShow('All')} result={`Show ${list.length} training${list.length === 1 ? '' : 's'}`} groups={[{ label: 'Show', options: ['All', 'Planned', 'Not planned'], value: [show], onChange: (v) => setShow(v[0]) }]} />}
    </>
  );
}

const MAIN_MUSCLES = ['Chest', 'Shoulders', 'Triceps', 'Back', 'Biceps', 'Legs', 'Core'];
const MORE_MUSCLES = MUSCLES.filter((m) => !MAIN_MUSCLES.includes(m));

export function ExerciseEdit({ id, onCreated }: { id?: string; onCreated?: (id: string, ex: Exercise) => void }) {
  const store = useStore();
  const nav = useNav();
  const { startExercise } = useStart();
  const existing = id ? store.exMap.get(id) : undefined;
  const q = nav.exFilter.q.trim();
  const [ex, setEx] = useState<Exercise>(() => existing || { name: !onCreated && q ? q[0].toUpperCase() + q.slice(1) : '', muscles: [], equipment: 'Dumbbells', type: 'weight', timed: false, defaultSets: [{ w: 10, r: 10 }, { w: 10, r: 10 }, { w: 10, r: 10 }], custom: true, createdAt: nowIso() });
  const [more, setMore] = useState(ex.muscles.some((m) => !MAIN_MUSCLES.includes(m)));
  const [err, setErr] = useState('');
  const [leave, setLeave] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  const start = useRef(JSON.stringify(ex));
  const body = useRef<HTMLDivElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const set = (p: Partial<Exercise>) => setEx((x) => ({ ...x, ...p }));
  const fail = (m: string) => { setErr(m); body.current?.scrollTo({ top: 0, behavior: 'smooth' }); };
  const save = () => {
    const name = ex.name.trim();
    if (!name) return fail('Give the exercise a name.');
    if (!ex.muscles.length) return fail('Pick at least one muscle group.');
    if (store.exercises.some((e) => e.id !== id && e.data.name.toLowerCase() === name.toLowerCase())) return fail('You already have an exercise with this name.');
    const eid = id || uid('ex-'); const data = { ...ex, name };
    store.save<Exercise>('exercise', eid, data);
    if (id) { store.toast('Exercise saved'); nav.pop(); } else if (onCreated) { onCreated(eid, data); store.toast(`${name} saved and added`); nav.pop(); } else { nav.setExFilter({ q: '' }); setSaved(eid); }
  };
  const pickPhoto = async (f: File) => { try { set({ photo: await photoToDataUrl(f) }); } catch { store.toast('This photo can’t be opened'); } };
  const open = () => { const s = saved!; setSaved(null); nav.replace({ name: 'exercise', id: s }); };
  return (
    <>
      <div className="band exercise" />
      <div className="statusbar-space" />
      <NavHeader title={id ? 'Edit exercise' : 'New exercise'} onBack={() => (JSON.stringify(ex) === start.current ? nav.pop() : setLeave(true))} backIcon="x" right={<button className="hdr-action" onClick={save}>Save</button>} />
      <div className="content" ref={body}>
        {err && <div className="error-box" role="alert">{err}</div>}
        <div style={{ position: 'relative' }}>
          <button className="photo" onClick={() => file.current?.click()}>
            {ex.photo ? <img src={ex.photo} alt="Exercise photo. Tap to change" /> : <><svg className="dash" aria-hidden><rect x=".5" y=".5" width="calc(100% - 1px)" height="103" rx="11.5" fill="none" stroke="var(--border-default)" strokeDasharray="6 4" /></svg><Icon name="image" size={24} /><span className="t-secondary">Add photo</span></>}
          </button>
          {ex.photo && <div style={{ position: 'absolute', right: 8, top: 8 }}><IconBtn sm name="x" label="Remove photo" onClick={() => set({ photo: undefined })} /></div>}
        </div>
        <input ref={file} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) pickPhoto(f); e.target.value = ''; }} />
        <label className="field"><span>Name</span><input className={`input ${err.includes('name') ? 'err' : ''}`} placeholder="e.g. Cable fly" value={ex.name} onChange={(e) => { set({ name: e.target.value }); setErr(''); }} /></label>
        <div className="field"><span>Type</span><Seg label="Type" value={ex.type} onChange={(type) => set({ type, equipment: type === 'bodyweight' ? 'Body weight' : ex.equipment === 'Body weight' ? 'Dumbbells' : ex.equipment, ...(type === 'bodyweight' && !existing ? { defaultSets: ex.defaultSets.map((s) => ({ ...s, w: 0 })) } : {}) })} options={[{ id: 'weight', label: 'Free weight' }, { id: 'bodyweight', label: 'Body weight' }]} /></div>
        <div className="row between"><span className="col gap-2"><span className="body-m-strong">Timed exercise</span><span className="body-s t-muted">For holds like planks or wall sits</span></span><Toggle on={ex.timed} label="Timed exercise" onChange={(timed) => set({ timed })} /></div>
        <div className="field"><span>Muscle groups</span>
          <div className="row gap-8 wrap">
            {[...MAIN_MUSCLES, ...(more ? MORE_MUSCLES : [])].map((m) => { const on = ex.muscles.includes(m); return <button key={m} className={`chip ${on ? 'on' : ''}`} aria-pressed={on} onClick={() => { set({ muscles: on ? ex.muscles.filter((x) => x !== m) : [...ex.muscles, m] }); setErr(''); }}>{m}</button>; })}
            {!more && <button className="chip" style={{ background: 'none', color: 'var(--accent)' }} onClick={() => setMore(true)}>More</button>}
          </div>
        </div>
        <SetsEditor sets={ex.defaultSets} ex={ex} onChange={(defaultSets) => set({ defaultSets })} />
        <div className="field"><span>Equipment</span><div className="row gap-8 wrap">{EQUIPMENT.map((m) => <button key={m} className={`chip ${ex.equipment === m ? 'on' : ''}`} aria-pressed={ex.equipment === m} onClick={() => set({ equipment: m })}>{m}</button>)}</div></div>
        <label className="field"><span>Notes</span><textarea className="input" placeholder="Optional: seat height, grip, cues…" value={ex.notes || ''} onChange={(e) => set({ notes: e.target.value })} /></label>
      </div>
      {leave && <Confirm title={id ? 'Discard changes?' : 'Discard this exercise?'} text="What you changed here won’t be saved." confirm="Discard" onClose={() => setLeave(false)} onConfirm={nav.pop} />}
      {saved && (
        <Sheet onClose={open}>
          <div className="row gap-12"><span className="lead" style={{ background: 'var(--accent-subtle)', color: 'var(--accent)' }}><Icon name="check" size={20} /></span><div className="col gap-2 grow"><span className="h3 ellipsis">{ex.name.trim()} saved</span><span className="body-s t-secondary">What do you want to do next?</span></div></div>
          <div className="list">
            <Row className="raised" lead={<Lead icon="clipboard" />} title="Add to an existing training" sub="Pick a training and where it applies" chevron onClick={() => { const s = saved; setSaved(null); nav.replace({ name: 'exercise', id: s }); nav.push({ name: 'addToTraining', exerciseId: s }); }} />
            <Row className="raised" lead={<Lead icon="play" />} title="Start an individual training" sub="Train now, build the session as you go" chevron onClick={() => { const s = saved; setSaved(null); startExercise(s); }} />
            <Row className="raised" lead={<Lead icon="check" />} title="Just save it" sub="Find it later with its saved weights" chevron onClick={open} />
          </div>
        </Sheet>
      )}
    </>
  );
}
