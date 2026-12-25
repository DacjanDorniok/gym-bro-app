import { useRef, useState } from 'react';
import { useStore, type Store } from '../store';
import { useNav } from '../nav';
import { useStart } from '../lib/actions';
import { ActionSheet, Button, Confirm, DayPick, Empty, Icon, IconBtn, LargeHeader, Lead, LineChart, NavHeader, Row, Section, Seg, SetsEditor, Sheet, Stat, Toggle } from '../ui/kit';
import { ExercisePicker } from '../ui/Picker';
import { OwnRest, RestSheet } from '../ui/RestSheet';
import { bestGain, exerciseHistory, lastSetsFor, mondayOf, plannedDays, todaysPlan } from '../lib/stats';
import { DAY_NAMES, type Exercise, type Plan, type PlanItem, type SetPlan } from '../lib/types';
import { dur, fmtDate, fmtRest, fmtShort, nowIso, num, restFor, sessionDuration, sessionVolume, startOfWeek, uid } from '../lib/util';

const range = (v: number[]) => { const a = Math.min(...v), b = Math.max(...v); return a === b ? num(a, 2) : `${num(a, 2)}–${num(b, 2)}`; };
/** "4 × 6–8 · 80 kg" */
export function setsLabel(sets: SetPlan[], ex?: Pick<Exercise, 'type' | 'timed'>) {
  if (!sets.length) return 'No sets yet';
  const w = sets.map((s) => s.w); const bw = ex?.type === 'bodyweight';
  return `${sets.length} × ${range(sets.map((s) => s.r))}${ex?.timed ? ' s' : ''}${Math.max(...w) > 0 ? ` · ${bw ? '+' : ''}${range(w)} kg` : bw ? '' : ' · 0 kg'}`;
}
export function daysLabel(p: Plan) { return p.days.length ? p.days.length === 7 ? 'Every day' : [...p.days].sort().map((d) => DAY_NAMES[d]).join(', ') + (p.every === 2 ? ' · every 2 weeks' : '') : 'Not planned'; }
export const countLabel = (n: number) => `${n} exercise${n === 1 ? '' : 's'}`;
function longDays(p: Plan) {
  const d = [...p.days].sort().map((i) => DAY_NAMES[i]);
  return d.length > 1 ? `${d.slice(0, -1).join(', ')} & ${d[d.length - 1]}` : d[0];
}

export function Trainings() {
  const { plans, sessions, exMap } = useStore();
  const nav = useNav();
  const { startPlan } = useStart();
  const tp = todaysPlan(plans);
  const last = sessions.find((s) => s.data.planId) || sessions[0];
  const gain = last ? bestGain(last, sessions, exMap) : null;
  return (
    <>
      <div className="band training" />
      <div className="statusbar-space" />
      <LargeHeader ctx="training" title="Training" right={<><IconBtn name="import" label="Import a training" onClick={() => nav.push({ name: 'import' })} /><IconBtn name="plus" accent label="New training" onClick={() => nav.push({ name: 'planEdit' })} /></>} />
      <div className="content with-nav">
        {tp && tp.plan.data.items.length > 0 && (
          <div className="card row gap-12">
            <button className="grow col" style={{ textAlign: 'left', gap: 3 }} onClick={() => nav.push({ name: 'plan', id: tp.plan.id })}>
              <span className="label-s t-accent">{tp.when === 'Today' ? 'Recommended for today' : tp.when === 'Up next' ? 'Up next' : `Next: ${tp.when}`}</span>
              <span className="h2 ellipsis" style={{ maxWidth: '100%' }}>{tp.plan.data.name}</span>
              <span className="body-s t-secondary ellipsis" style={{ maxWidth: '100%' }}>{tp.plan.data.days.length ? `Planned ${longDays(tp.plan.data)}` : 'Not planned'} · {countLabel(tp.plan.data.items.length)}</span>
            </button>
            <IconBtn name="play" accent lg label={`Start ${tp.plan.data.name}`} onClick={() => startPlan(tp.plan.id)} />
          </div>
        )}
        {last && (
          <>
            <Section title="Last training" />
            <Row lead={<Lead icon="clipboard" tone="training" />} title={last.data.name} sub={`${fmtDate(last.data.startedAt)} · ${dur(sessionDuration(last.data))}`} right={gain && <span className="data-m t-accent">{gain}</span>} chevron onClick={() => nav.push({ name: 'sessionDetail', id: last.id })} />
          </>
        )}
        <Section title="My trainings" right={<span className="label-s t-accent">{plans.length}</span>} />
        {plans.length ? (
          <div className="list">
            {plans.map((p) => <Row key={p.id} lead={<Lead icon="clipboard" tone="training" />} title={p.data.name} sub={`${countLabel(p.data.items.length)} · ${daysLabel(p.data)}`} chevron onClick={() => nav.push({ name: 'plan', id: p.id })} />)}
          </div>
        ) : (
          <Empty ctx="training" title="No trainings yet" text="Pick exercises, set your sets and reps, and choose the days you train." action={<div className="btns"><Button size="s" variant="secondary" icon="plus" onClick={() => nav.push({ name: 'planEdit' })}>Create training</Button></div>} />
        )}
      </div>
    </>
  );
}

function RestToggleRow({ plan, onEdit, onToggle }: { plan: Plan; onEdit: () => void; onToggle: (on: boolean) => void }) {
  return (
    <div className="row between">
      <button className="row gap-10 hit" onClick={onEdit} aria-label={plan.rest ? `Rest timer, ${fmtRest(plan.rest)}. Change` : 'Set rest timer'}><Icon name="timer" size={18} className="t-secondary" /><span className="body-m">Rest timer{plan.rest ? ` · ${fmtRest(plan.rest)}` : ''}</span></button>
      <Toggle on={plan.rest > 0} label="Rest timer" onChange={onToggle} />
    </div>
  );
}

export function PlanDetail({ id }: { id: string }) {
  const store = useStore();
  const nav = useNav();
  const { startPlan } = useStart();
  const [menu, setMenu] = useState(false);
  const [del, setDel] = useState(false);
  const [picker, setPicker] = useState(false);
  const [rest, setRest] = useState(false);
  const [editIdx, setEditIdx] = useState<number | null>(null);
  const [startAt, setStartAt] = useState<number | null>(null);
  const p = store.plans.find((x) => x.id === id);
  if (!p) return <><div className="statusbar-space" /><NavHeader title="Training" onBack={nav.pop} /><div className="content"><Empty ctx="training" title="This training was deleted" /></div></>;
  const plan = p.data;
  const update = (patch: Partial<Plan>) => store.save<Plan>('plan', id, { ...plan, ...patch });
  const base = plan.rest;
  const cycle = !plan.days.length ? 'Not planned' : plan.every === 2 ? `Every 2 weeks · ${plannedDays(plan, startOfWeek()).length ? 'this week' : 'next week'}` : 'Every week';
  const from = startAt !== null ? plan.items[startAt] : undefined;
  const fromEx = from && store.exMap.get(from.exerciseId);
  const fromLast = from && exerciseHistory(from.exerciseId, store.sessions)[0];

  return (
    <>
      <div className="band training" />
      <div className="statusbar-space" />
      <NavHeader title={plan.name} onBack={nav.pop} right={<div className="row gap-8"><IconBtn name="chart" label="Statistics of this training" onClick={() => nav.push({ name: 'planStats', id })} /><IconBtn name="more" label="More" onClick={() => setMenu(true)} /></div>} />
      <div className="content with-footer">
        {plan.description && <div className="body-m t-secondary" style={{ whiteSpace: 'pre-line' }}>{plan.description}</div>}
        <div className="card col gap-12">
          <div className="row between label-s t-muted"><span>Planned days</span><span>{cycle}</span></div>
          <DayPick days={plan.days} onChange={(days) => update({ days })} />
          <div className="divider" />
          <RestToggleRow plan={plan} onEdit={() => setRest(true)} onToggle={(v) => update({ rest: v ? store.profile.restDefault || 90 : 0 })} />
        </div>
        <Section title={`Exercises · ${plan.items.length}`} right={<button className="link" onClick={() => setPicker(true)}><Icon name="plus" size={14} />Add</button>} />
        {plan.items.length ? (
          <div className="list">
            {plan.items.map((it, i) => {
              const ex = store.exMap.get(it.exerciseId);
              return (
                <div key={it.exerciseId + i} className="list-row num">
                  <button className="row-main tap" onClick={() => setEditIdx(i)}>
                    <Lead tone="exercise" s36>{String(i + 1).padStart(2, '0')}</Lead>
                    <span className="row-text"><span className="body-m-strong ellipsis">{ex?.name || 'Deleted exercise'}</span><span className="row-sub ellipsis">{setsLabel(it.sets, ex)}<OwnRest base={base} own={it.rest} /></span></span>
                  </button>
                  {ex && <button className="play-s hit" aria-label={`Start from ${ex.name}`} onClick={() => setStartAt(i)}><Icon name="play" size={12} /></button>}
                </div>
              );
            })}
          </div>
        ) : (
          <Empty ctx="exercise" title="No exercises yet" text="Search your library or create a new one." action={<AddButtons onSearch={() => setPicker(true)} onCreate={() => nav.push({ name: 'exerciseEdit', onCreated: (eid, ex) => update({ items: [...plan.items, newItem(eid, store, ex)] }) })} />} />
        )}
        {!!plan.oneOff?.length && (
          <>
            <Section title="Only next session" />
            <div className="list">{plan.oneOff.map((it, i) => { const ex = store.exMap.get(it.exerciseId); return <Row key={i} lead={<Lead icon="dumbbell" tone="exercise" photo={ex?.photo} />} title={ex?.name || 'Deleted exercise'} sub={setsLabel(it.sets, ex)} right={<IconBtn name="x" sm label={`Remove ${ex?.name}`} onClick={() => update({ oneOff: plan.oneOff!.filter((_, j) => j !== i) })} />} />; })}</div>
          </>
        )}
      </div>
      <div className="footer"><Button block glow icon="play" disabled={!plan.items.length} onClick={() => startPlan(id)}>Start training</Button></div>

      {from && fromEx && (
        <Sheet onClose={() => setStartAt(null)} title={<span style={{ whiteSpace: 'normal' }}>Start from {fromEx.name}?</span>}>
          <div className="body-m t-secondary">The training begins with this exercise, then continues in your planned order. Weights load from last time.</div>
          <Row className="raised" lead={<Lead icon="dumbbell" tone="exercise" photo={fromEx.photo} />} title={fromEx.name} sub={<>{fromLast ? `Last time · ${setsLabel(fromLast.sets, fromEx)}` : `Planned · ${setsLabel(from.sets, fromEx)}`}<OwnRest base={base} own={from.rest} /></>} />
          <Button block glow icon="play" onClick={() => { const at = startAt!; setStartAt(null); startPlan(id, at); }}>Start training</Button>
          <Button block variant="secondary" onClick={() => setStartAt(null)}>Cancel</Button>
        </Sheet>
      )}
      {menu && <ActionSheet onClose={() => setMenu(false)} title={plan.name} actions={[
        { label: 'Edit training', icon: 'edit', onClick: () => nav.push({ name: 'planEdit', id }) },
        { label: 'Duplicate', icon: 'repeat', onClick: () => { const nid = uid('p-'); store.save<Plan>('plan', nid, { ...plan, name: plan.name + ' (copy)', createdAt: nowIso(), lastUsed: undefined }); store.toast('Training duplicated'); nav.replace({ name: 'plan', id: nid }); } },
        { label: 'Share as text', icon: 'share', onClick: () => sharePlan(plan, store.exMap, store.toast) },
        { label: 'Delete training', icon: 'x', danger: true, onClick: () => setDel(true) },
      ]} />}
      {rest && <RestSheet mode="training" base={base} fallback={store.profile.restDefault || 90} onClose={() => setRest(false)} onSave={(r) => update({ rest: r })} />}
      {del && <Confirm title="Delete this training?" text="Your past sessions stay in your history." onClose={() => setDel(false)} onConfirm={() => { store.remove('plan', id); store.toast('Training deleted'); nav.pop(); }} />}
      {picker && <ExercisePicker onClose={() => setPicker(false)} onPick={(ids) => update({ items: [...plan.items, ...ids.map((eid) => newItem(eid, store))] })} />}
      {editIdx !== null && plan.items[editIdx] && (
        <ItemSheet item={plan.items[editIdx]} index={editIdx} count={plan.items.length} base={base} onClose={() => setEditIdx(null)}
          onChange={(it, planRest) => update({ items: plan.items.map((x, i) => (i === editIdx ? it : x)), ...(planRest ? { rest: planRest } : {}) })}
          onRemove={() => { update({ items: plan.items.filter((_, i) => i !== editIdx) }); setEditIdx(null); }}
          onMove={(d) => { const items = [...plan.items]; const j = editIdx + d; [items[editIdx], items[j]] = [items[j], items[editIdx]]; update({ items }); setEditIdx(j); }} />
      )}
    </>
  );
}

/** New exercise in a training: start from the last logged sets, then from the exercise's own defaults. */
export function newItem(exerciseId: string, store: Pick<Store, 'exMap' | 'sessions'>, fresh?: Exercise): PlanItem {
  const ex = fresh || store.exMap.get(exerciseId);
  const sets = lastSetsFor(exerciseId, store.sessions) || (ex?.defaultSets.length ? ex.defaultSets : [{ w: 0, r: 10 }]);
  return { exerciseId, sets: sets.map((s) => ({ w: s.w, r: s.r })) };
}

function AddButtons({ onSearch, onCreate }: { onSearch: () => void; onCreate: () => void }) {
  return <div className="btns"><Button size="s" variant="secondary" icon="search" onClick={onSearch}>Search</Button><Button size="s" variant="secondary" icon="plus" onClick={onCreate}>Create</Button></div>;
}

function sharePlan(plan: Plan, exMap: Map<string, Exercise>, toast: (m: string) => void) {
  const text = `${plan.name}\n` + plan.items.filter((it) => exMap.has(it.exerciseId)).map((it) => `${exMap.get(it.exerciseId)!.name} ${it.sets.length}x${it.sets[0]?.r ?? 10}${it.sets[0]?.w ? ' @ ' + it.sets[0].w + ' kg' : ''}${it.rest !== undefined && plan.rest ? `, rest ${it.rest} s` : ''}`).join('\n');
  if (navigator.share) navigator.share({ title: plan.name, text }).catch(() => {});
  else navigator.clipboard?.writeText(text).then(() => toast('Copied to clipboard'));
}

/** Edit one exercise of a training: sets, its own rest time, position. */
function ItemSheet({ item, index, count, base, onClose, onChange, onRemove, onMove }: { item: PlanItem; index: number; count: number; base: number; onClose: () => void; onChange: (it: PlanItem, planRest?: number) => void; onRemove: () => void; onMove: (d: -1 | 1) => void }) {
  const { exMap, profile } = useStore();
  const [rest, setRest] = useState(false);
  const ex = exMap.get(item.exerciseId);
  const r = restFor(base, item.rest);
  const own = item.rest !== undefined && base > 0;
  return (
    <Sheet onClose={onClose} title={ex?.name || 'Deleted exercise'} tag={<span className="tag">{index + 1} of {count}</span>}>
      <SetsEditor raised sets={item.sets} ex={ex} onChange={(sets) => onChange({ ...item, sets })} />
      <button className="list-row raised tap" onClick={() => setRest(true)}>
        <span className="lead" style={own ? { background: 'var(--warning-subtle)', color: 'var(--warning)' } : undefined}><Icon name="timer" size={20} /></span>
        <span className="row-text"><span className="body-m-strong">Rest time</span><span className="row-sub ellipsis">{!base ? 'Timer is off for this training' : own ? 'Only for this exercise' : 'Same as the training'}</span></span>
        <span className={`data-m ${own ? 't-warning' : 't-muted'}`}>{r ? fmtRest(r) : 'Off'}</span>
        <Icon name="chevron-right" size={18} className="chev" />
      </button>
      <div className="row between">
        <div className="row gap-8"><IconBtn name="chevron-up" label="Move up" onClick={() => index > 0 && onMove(-1)} style={index === 0 ? { opacity: 0.4 } : undefined} /><IconBtn name="chevron-down" label="Move down" onClick={() => index < count - 1 && onMove(1)} style={index === count - 1 ? { opacity: 0.4 } : undefined} /></div>
        <Button size="s" variant="danger" onClick={onRemove}>Remove</Button>
      </div>
      <Button block glow onClick={onClose}>Done</Button>
      {rest && <RestSheet mode="exercise" name={ex?.name || 'Exercise'} base={base} fallback={profile.restDefault || 90} own={item.rest} onClose={() => setRest(false)} onSave={(v) => onChange({ ...item, rest: v }, base ? undefined : profile.restDefault || 90)} />}
    </Sheet>
  );
}

export function PlanEdit({ id, addExerciseId }: { id?: string; addExerciseId?: string }) {
  const store = useStore();
  const nav = useNav();
  const existing = id ? store.plans.find((p) => p.id === id)?.data : undefined;
  const [plan, setPlan] = useState<Plan>(() => existing || { name: '', description: '', days: [], every: 1, rest: store.profile.restDefault || 90, items: addExerciseId ? [newItem(addExerciseId, store)] : [], createdAt: nowIso() });
  const [cycle, setCycle] = useState<'1' | '2' | 'none'>(!plan.days.length && existing ? 'none' : plan.every === 2 ? '2' : '1');
  const keepDays = useRef<number[]>(plan.days);
  const [picker, setPicker] = useState(false);
  const [rest, setRest] = useState(false);
  const [leave, setLeave] = useState(false);
  const [editIdx, setEditIdx] = useState<number | null>(null);
  const [err, setErr] = useState('');
  const body = useRef<HTMLDivElement>(null);
  const start = useRef(JSON.stringify(plan));
  const set = (patch: Partial<Plan>) => setPlan((p) => ({ ...p, ...patch }));
  const add = (ids: string[]) => setPlan((p) => ({ ...p, items: [...p.items, ...ids.map((eid) => newItem(eid, store))] }));
  const pickCycle = (c: '1' | '2' | 'none') => {
    setCycle(c);
    if (c === 'none') { if (plan.days.length) keepDays.current = plan.days; set({ days: [], every: 1, anchor: undefined }); }
    else set({ days: plan.days.length ? plan.days : keepDays.current, every: c === '2' ? 2 : 1, anchor: c === '2' ? plan.anchor || mondayOf() : undefined });
  };
  const pickDays = (days: number[]) => { set({ days }); if (cycle === 'none' && days.length) setCycle('1'); };
  const nextWeek = plan.every === 2 && plan.anchor ? !plannedDays({ ...plan, days: [0] }, startOfWeek()).length : false;
  const save = () => {
    if (!plan.name.trim()) { setErr('Give your training a name.'); body.current?.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    const pid = id || uid('p-');
    store.save<Plan>('plan', pid, { ...plan, name: plan.name.trim() });
    store.toast(id ? 'Training saved' : 'Training created');
    if (id) nav.pop(); else nav.replace({ name: 'plan', id: pid });
  };
  const create = () => nav.push({ name: 'exerciseEdit', onCreated: (eid, ex) => setPlan((p) => ({ ...p, items: [...p.items, newItem(eid, store, ex)] })) });
  return (
    <>
      <div className="band training" />
      <div className="statusbar-space" />
      <NavHeader title={id ? 'Edit training' : 'New training'} onBack={() => (JSON.stringify(plan) === start.current ? nav.pop() : setLeave(true))} backIcon="x" right={<button className="hdr-action" onClick={save}>Save</button>} />
      <div className="content" ref={body}>
        {err && <div className="error-box" role="alert">{err}</div>}
        <label className="field"><span>Name</span><input className={`input ${err ? 'err' : ''}`} placeholder="e.g. Push Day A" value={plan.name} onChange={(e) => { set({ name: e.target.value }); setErr(''); }} /></label>
        <label className="field"><span>Description</span><textarea className="input auto" rows={1} placeholder="Optional: focus, how to progress…" value={plan.description} onChange={(e) => set({ description: e.target.value })} /></label>
        <div className="card col gap-12">
          <span className="label-s t-muted">Planned days</span>
          <DayPick days={plan.days} onChange={pickDays} />
          <Seg label="Repeat" value={cycle} onChange={pickCycle} options={[{ id: '1', label: 'Weekly' }, { id: '2', label: 'Every 2 weeks' }, { id: 'none', label: 'Not planned' }]} />
          {cycle === '2' && <div className="row between"><span className="label-s t-muted">Starts</span><div className="row gap-8">{[false, true].map((n) => <button key={String(n)} className={`tag hit ${nextWeek === n ? 'mint' : ''}`} onClick={() => { const d = startOfWeek(); if (n) d.setDate(d.getDate() + 7); set({ anchor: mondayOf(d) }); }}>{n ? 'Next week' : 'This week'}</button>)}</div></div>}
          <div className="divider" />
          <RestToggleRow plan={plan} onEdit={() => setRest(true)} onToggle={(v) => set({ rest: v ? store.profile.restDefault || 90 : 0 })} />
        </div>
        <Section title="Exercises" right={<span className="label-s t-accent">{plan.items.length}</span>} />
        {plan.items.length ? (
          <>
            <div className="list">
              {plan.items.map((it, i) => {
                const ex = store.exMap.get(it.exerciseId);
                return (
                  <button key={it.exerciseId + i} className="list-row num tap" onClick={() => setEditIdx(i)}>
                    <Lead tone="exercise" s36>{String(i + 1).padStart(2, '0')}</Lead>
                    <span className="row-text"><span className="body-m-strong ellipsis">{ex?.name || 'Deleted exercise'}</span><span className="row-sub ellipsis">{setsLabel(it.sets, ex)}<OwnRest base={plan.rest} own={it.rest} /></span></span>
                    <Icon name="chevron-right" size={18} className="chev" />
                  </button>
                );
              })}
            </div>
            <div className="empty" style={{ padding: 0, background: 'none' }}><AddButtons onSearch={() => setPicker(true)} onCreate={create} /></div>
          </>
        ) : (
          <Empty ctx="exercise" title="No exercises yet" text="Search your library or create a new one." action={<AddButtons onSearch={() => setPicker(true)} onCreate={create} />} />
        )}
        {!id && !plan.items.length && <Row lead={<Lead icon="import" />} title="Import a training" sub="Paste it from notes or another app" chevron onClick={() => nav.replace({ name: 'import' })} />}
      </div>
      {leave && <Confirm title={id ? 'Discard changes?' : 'Discard this training?'} text="What you changed here won’t be saved." confirm="Discard" onClose={() => setLeave(false)} onConfirm={nav.pop} />}
      {rest && <RestSheet mode="training" base={plan.rest} fallback={store.profile.restDefault || 90} onClose={() => setRest(false)} onSave={(r) => set({ rest: r })} />}
      {picker && <ExercisePicker onClose={() => setPicker(false)} onPick={add} />}
      {editIdx !== null && plan.items[editIdx] && (
        <ItemSheet item={plan.items[editIdx]} index={editIdx} count={plan.items.length} base={plan.rest} onClose={() => setEditIdx(null)}
          onChange={(it, planRest) => set({ items: plan.items.map((x, i) => (i === editIdx ? it : x)), ...(planRest ? { rest: planRest } : {}) })}
          onRemove={() => { set({ items: plan.items.filter((_, i) => i !== editIdx) }); setEditIdx(null); }}
          onMove={(d) => { const items = [...plan.items]; const j = editIdx + d; [items[editIdx], items[j]] = [items[j], items[editIdx]]; set({ items }); setEditIdx(j); }} />
      )}
    </>
  );
}

/** Opened from the chart button on a training: how this training developed. */
export function PlanStats({ id }: { id: string }) {
  const store = useStore();
  const nav = useNav();
  const plan = store.plans.find((x) => x.id === id)?.data;
  const list = store.sessions.filter((s) => s.data.planId === id);
  const pts = [...list].reverse().map((s) => ({ x: new Date(s.data.startedAt).getTime(), y: Math.round(sessionVolume(s.data)), label: fmtShort(s.data.startedAt) }));
  const avg = list.length ? list.reduce((a, s) => a + sessionDuration(s.data), 0) / list.length : 0;
  return (
    <>
      <div className="band training" />
      <div className="statusbar-space" />
      <NavHeader title={plan?.name || 'Training'} onBack={nav.pop} />
      <div className="content">
        {!list.length ? <Empty ctx="stats" title="No sessions yet" text="Finish this training once and its progress appears here." /> : (
          <>
            <div className="row stretch gap-8">
              <Stat label="Sessions" value={String(list.length)} />
              <Stat label="Avg. time" value={String(Math.round(avg / 60))} unit="min" />
              <Stat label="Best volume" value={num(Math.max(...pts.map((x) => x.y)) / 1000, 1)} unit="t" />
            </div>
            <div className="card col gap-12"><div className="row between"><span className="body-m-strong">Volume per session</span><span className="label-s t-muted">All time</span></div><LineChart points={pts} unit=" kg" label="Volume per session" /></div>
            <Section title="History" />
            <div className="list">{list.map((s) => <Row key={s.id} lead={<Lead icon="calendar" />} title={fmtDate(s.data.startedAt)} sub={`${dur(sessionDuration(s.data))} · ${num(sessionVolume(s.data), 0)} kg`} chevron onClick={() => nav.push({ name: 'sessionDetail', id: s.id })} />)}</div>
          </>
        )}
      </div>
    </>
  );
}
