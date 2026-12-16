import { useState } from 'react';
import { useStore } from '../store';
import { useNav } from '../nav';
import { useStart } from '../lib/actions';
import { ActionSheet, Button, Confirm, ContextPill, Empty, Icon, IconBtn, LargeHeader, MiniStepper, NavHeader, Sheet, Toggle } from '../ui/kit';
import { ExercisePicker } from '../ui/Picker';
import { musclesOf } from './Home';
import { lastSetsFor, todaysPlan } from '../lib/stats';
import { DAY_NAMES, DAY_SHORT, type Plan, type PlanItem, type SetPlan } from '../lib/types';
import { dur, fmtDate, nowIso, num, relDay, sessionDuration, sessionVolume, uid } from '../lib/util';

function setsLabel(sets: SetPlan[], bodyweight?: boolean) {
  if (!sets.length) return 'No sets yet';
  const r = sets[0].r, w = sets[0].w;
  const same = sets.every((s) => s.r === r && s.w === w);
  if (same) return `${sets.length} × ${r}${bodyweight && !w ? '' : ` · ${num(w, 2)} kg`}`;
  return `${sets.length} sets · ${sets.map((s) => s.r).join('/')} reps`;
}
function daysLabel(days: number[]) { return days.length ? [...days].sort().map((d) => DAY_NAMES[d]).join(', ') : 'Not planned'; }

export function Trainings() {
  const { plans, sessions, exMap } = useStore();
  const nav = useNav();
  const { startPlan } = useStart();
  const tp = todaysPlan(plans);
  const last = sessions.find((s) => s.data.planId) || sessions[0];
  return (
    <>
      <div className="band training" />
      <div className="statusbar-space" />
      <LargeHeader ctx="training" title="Training" right={<div className="row gap-8"><IconBtn name="import" label="Import a training" onClick={() => nav.push({ name: 'import' })} /><IconBtn name="plus" accent label="New training" onClick={() => nav.push({ name: 'planEdit' })} /></div>} />
      <div className="content with-nav">
        {tp && tp.plan.data.items.length > 0 && (
          <div className="card row gap-16" style={{ padding: 16 }}>
            <button className="grow col gap-4" style={{ textAlign: 'left', minWidth: 0 }} onClick={() => nav.push({ name: 'plan', id: tp.plan.id })}>
              <span className="label-s t-accent">{tp.when === 'Today' ? 'Recommended for today' : `Next: ${tp.when}`}</span>
              <span className="h2 ellipsis">{tp.plan.data.name}</span>
              <span className="body-s t-muted ellipsis">{daysLabel(tp.plan.data.days)} · {tp.plan.data.items.length} exercises</span>
            </button>
            <IconBtn name="play" accent lg label={`Start ${tp.plan.data.name}`} onClick={() => startPlan(tp.plan.id)} />
          </div>
        )}
        {last && (
          <>
            <div className="sec-row"><span className="h3">Last training</span></div>
            <button className="list-row tap" onClick={() => nav.push({ name: 'sessionDetail', id: last.id })}>
              <span className="lead training"><Icon name="clipboard" size={20} /></span>
              <span className="grow col" style={{ minWidth: 0 }}>
                <span className="body-m-strong ellipsis">{last.data.name}</span>
                <span className="body-s t-muted">{fmtDate(last.data.startedAt)} · {dur(sessionDuration(last.data))}</span>
              </span>
              <span className="data-m t-accent">{num(sessionVolume(last.data) / 1000, 2)} t</span>
            </button>
          </>
        )}
        <div className="sec-row"><span className="h3">My trainings</span><span className="label-s t-muted">{plans.length}</span></div>
        {plans.length ? (
          <div className="list">
            {plans.map((p) => (
              <button key={p.id} className="list-row tap" onClick={() => nav.push({ name: 'plan', id: p.id })}>
                <span className="lead training"><Icon name="clipboard" size={20} /></span>
                <span className="grow col" style={{ minWidth: 0 }}>
                  <span className="body-m-strong ellipsis">{p.data.name}</span>
                  <span className="body-s t-muted ellipsis">{p.data.items.length} exercises · {daysLabel(p.data.days)}{musclesOf(p.data, exMap) ? ' · ' + musclesOf(p.data, exMap) : ''}</span>
                </span>
                <Icon name="chevron-right" size={18} style={{ color: 'var(--text-muted)' }} />
              </button>
            ))}
          </div>
        ) : (
          <Empty ctx="training" title="No trainings yet" text="Create your first training plan: pick exercises, set your sets and reps, and choose the days you train." action={<Button icon="plus" glow onClick={() => nav.push({ name: 'planEdit' })}>Create training</Button>} />
        )}
      </div>
    </>
  );
}

export function PlanDetail({ id }: { id: string }) {
  const store = useStore();
  const nav = useNav();
  const { startPlan } = useStart();
  const [menu, setMenu] = useState(false);
  const [del, setDel] = useState(false);
  const [picker, setPicker] = useState(false);
  const [editIdx, setEditIdx] = useState<number | null>(null);
  const p = store.plans.find((x) => x.id === id);
  if (!p) return <><div className="statusbar-space" /><NavHeader title="Training" onBack={nav.pop} /><Empty ctx="training" title="This training was deleted" /></>;
  const plan = p.data;
  const update = (patch: Partial<Plan>) => store.save('plan', id, { ...plan, ...patch });
  const history = store.sessions.filter((s) => s.data.planId === id);

  return (
    <>
      <div className="band training" />
      <div className="statusbar-space" />
      <NavHeader title={plan.name} pill={<ContextPill ctx="training" label="Training plan" />} onBack={nav.pop} right={<IconBtn name="more" label="More" onClick={() => setMenu(true)} />} />
      <div className="content with-footer">
        {plan.description && <div className="body-m t-secondary">{plan.description}</div>}
        <div className="card col gap-16">
          <div className="row between"><span className="label-s t-secondary">Planned days</span><span className="label-s t-muted">Every week</span></div>
          <div className="daypick">
            {DAY_SHORT.map((d, i) => <button key={i} className={plan.days.includes(i) ? 'on' : ''} onClick={() => update({ days: plan.days.includes(i) ? plan.days.filter((x) => x !== i) : [...plan.days, i].sort() })}>{d}</button>)}
          </div>
          <div className="divider" />
          <div className="row between">
            <span className="row gap-8"><Icon name="timer" size={18} style={{ color: 'var(--text-muted)' }} /><span className="body-m">Rest timer{plan.rest ? ` · ${plan.rest} s` : ''}</span></span>
            <span className="row gap-16">
              {plan.rest > 0 && <MiniStepper value={plan.rest} step={15} label="Rest seconds" decimals={0} onChange={(v) => update({ rest: Math.max(15, v) })} />}
              <Toggle on={plan.rest > 0} label="Rest timer" onChange={(v) => update({ rest: v ? store.profile.restDefault || 90 : 0 })} />
            </span>
          </div>
        </div>
        <div className="sec-row"><span className="h3">Exercises · {plan.items.length}</span><button className="link row gap-4" onClick={() => setPicker(true)}><Icon name="plus" size={16} />Add</button></div>
        {plan.items.length ? (
          <div className="list">
            {plan.items.map((it, i) => {
              const ex = store.exMap.get(it.exerciseId);
              return (
                <div key={it.exerciseId + i} className="list-row" style={{ paddingRight: 16 }}>
                  <button className="row gap-16 grow tap" style={{ textAlign: 'left', minWidth: 0 }} onClick={() => setEditIdx(i)}>
                    <span className="lead exercise num">{String(i + 1).padStart(2, '0')}</span>
                    <span className="grow col" style={{ minWidth: 0 }}>
                      <span className="body-m-strong ellipsis">{ex?.name || 'Deleted exercise'}</span>
                      <span className="body-s t-muted">{setsLabel(it.sets, ex?.type === 'bodyweight')}</span>
                    </span>
                  </button>
                  <IconBtn name="play" label={`Start from ${ex?.name}`} size={16} onClick={() => startPlan(id, i)} style={{ width: 40, height: 40, background: 'var(--accent-subtle)', color: 'var(--accent)' }} />
                </div>
              );
            })}
          </div>
        ) : (
          <Empty ctx="training" icon="dumbbell" title="No exercises yet" text="Add exercises from your library to build this training." action={<Button size="s" variant="secondary" icon="plus" onClick={() => setPicker(true)}>Add exercises</Button>} />
        )}
        {history.length > 0 && (
          <>
            <div className="sec-row"><span className="h3">History</span><span className="label-s t-muted">{history.length} sessions</span></div>
            <div className="list">
              {history.slice(0, 5).map((s) => (
                <button key={s.id} className="list-row tap" onClick={() => nav.push({ name: 'sessionDetail', id: s.id })} style={{ minHeight: 56 }}>
                  <span className="lead"><Icon name="calendar" size={18} /></span>
                  <span className="grow col"><span className="body-m-strong">{relDay(s.data.startedAt)}</span><span className="body-s t-muted">{dur(sessionDuration(s.data))} · {num(sessionVolume(s.data) / 1000, 2)} t</span></span>
                  <Icon name="chevron-right" size={18} style={{ color: 'var(--text-muted)' }} />
                </button>
              ))}
            </div>
          </>
        )}
      </div>
      <div className="footer fade"><Button block glow icon="play" disabled={!plan.items.length} onClick={() => startPlan(id)}>Start training</Button></div>

      {menu && <ActionSheet onClose={() => setMenu(false)} title={plan.name} actions={[
        { label: 'Edit training', icon: 'edit', onClick: () => nav.push({ name: 'planEdit', id }) },
        { label: 'Duplicate', icon: 'repeat', onClick: () => { const nid = uid('p-'); store.save('plan', nid, { ...plan, name: plan.name + ' (copy)', createdAt: nowIso(), lastUsed: undefined }); store.toast('Training duplicated'); nav.replace({ name: 'plan', id: nid }); } },
        { label: 'Share as text', icon: 'share', onClick: () => sharePlan(plan, store.exMap, store.toast) },
        { label: 'Delete training', icon: 'x', danger: true, onClick: () => setDel(true) },
      ]} />}
      {del && <Confirm title="Delete this training?" text="Your past sessions stay in your history." onClose={() => setDel(false)} onConfirm={() => { store.remove('plan', id); store.toast('Training deleted'); nav.pop(); }} />}
      {picker && <ExercisePicker onClose={() => setPicker(false)} onPick={(ids) => update({ items: [...plan.items, ...ids.map((eid) => newItem(eid, store))] })} />}
      {editIdx !== null && plan.items[editIdx] && (
        <ItemSheet item={plan.items[editIdx]} index={editIdx} count={plan.items.length} onClose={() => setEditIdx(null)}
          onChange={(it) => update({ items: plan.items.map((x, i) => (i === editIdx ? it : x)) })}
          onRemove={() => { update({ items: plan.items.filter((_, i) => i !== editIdx) }); setEditIdx(null); }}
          onMove={(d) => { const items = [...plan.items]; const j = editIdx + d; [items[editIdx], items[j]] = [items[j], items[editIdx]]; update({ items }); setEditIdx(j); }} />
      )}
    </>
  );
}

function newItem(exerciseId: string, store: ReturnType<typeof useStore>): PlanItem {
  const ex = store.exMap.get(exerciseId);
  const sets = lastSetsFor(exerciseId, store.sessions) || ex?.defaultSets || [{ w: 0, r: 10 }];
  return { exerciseId, sets: sets.map((s) => ({ ...s })) };
}

function sharePlan(plan: Plan, exMap: Map<string, { name: string }>, toast: (m: string) => void) {
  const text = `${plan.name}\n` + plan.items.map((it) => `${exMap.get(it.exerciseId)?.name} ${it.sets.length}x${it.sets[0]?.r ?? 10}${it.sets[0]?.w ? ' @ ' + it.sets[0].w + ' kg' : ''}`).join('\n');
  if (navigator.share) navigator.share({ title: plan.name, text }).catch(() => {});
  else navigator.clipboard?.writeText(text).then(() => toast('Copied to clipboard'));
}

export function ItemSheet({ item, index, count, onClose, onChange, onRemove, onMove }: { item: PlanItem; index: number; count: number; onClose: () => void; onChange: (it: PlanItem) => void; onRemove: () => void; onMove: (d: -1 | 1) => void }) {
  const { exMap, profile } = useStore();
  const ex = exMap.get(item.exerciseId);
  const bw = ex?.type === 'bodyweight';
  const setAt = (i: number, patch: Partial<SetPlan>) => onChange({ ...item, sets: item.sets.map((s, j) => (j === i ? { ...s, ...patch } : s)) });
  return (
    <Sheet onClose={onClose} title={ex?.name || 'Exercise'}>
      <div className="col gap-8">
        <div className="row between label-s t-muted" style={{ padding: '0 4px' }}><span>Set</span><span style={{ marginLeft: 'auto', marginRight: 32 }}>{bw ? 'Extra kg' : 'Weight kg'}</span><span style={{ width: 136, textAlign: 'center' }}>{ex?.timed ? 'Seconds' : 'Reps'}</span></div>
        {item.sets.map((s, i) => (
          <div key={i} className="set-row" style={{ background: 'var(--bg-raised)', gap: 8 }}>
            <span className="set-dot next" style={{ background: 'var(--bg-surface)' }}>{i + 1}</span>
            <span className="grow" />
            <MiniStepper value={s.w} step={profile.weightStep} label={`Set ${i + 1} weight`} onChange={(w) => setAt(i, { w })} />
            <MiniStepper value={s.r} step={ex?.timed ? 5 : 1} decimals={0} label={`Set ${i + 1} reps`} onChange={(r) => setAt(i, { r })} />
            <button aria-label={`Remove set ${i + 1}`} onClick={() => onChange({ ...item, sets: item.sets.filter((_, j) => j !== i) })} style={{ color: 'var(--text-muted)', padding: 4 }}><Icon name="x" size={16} /></button>
          </div>
        ))}
        <Button size="s" variant="secondary" icon="plus" onClick={() => onChange({ ...item, sets: [...item.sets, { ...(item.sets[item.sets.length - 1] || { w: 0, r: 10 }) }] })}>Add set</Button>
      </div>
      <div className="row gap-8">
        <Button size="s" variant="ghost" icon="chevron-left" disabled={index === 0} onClick={() => onMove(-1)}>Move up</Button>
        <Button size="s" variant="ghost" disabled={index === count - 1} onClick={() => onMove(1)}>Move down</Button>
        <span className="grow" />
        <Button size="s" variant="danger" onClick={onRemove}>Remove</Button>
      </div>
      <Button block onClick={onClose}>Done</Button>
    </Sheet>
  );
}

export function PlanEdit({ id, addExerciseId }: { id?: string; addExerciseId?: string }) {
  const store = useStore();
  const nav = useNav();
  const existing = id ? store.plans.find((p) => p.id === id)?.data : undefined;
  const [plan, setPlan] = useState<Plan>(() => existing || { name: '', description: '', days: [], rest: store.profile.restDefault || 90, items: addExerciseId ? [newItem(addExerciseId, store)] : [], createdAt: nowIso() });
  const [picker, setPicker] = useState(false);
  const [editIdx, setEditIdx] = useState<number | null>(null);
  const [err, setErr] = useState('');
  const set = (patch: Partial<Plan>) => setPlan((p) => ({ ...p, ...patch }));
  const save = () => {
    if (!plan.name.trim()) { setErr('Give your training a name.'); return; }
    const pid = id || uid('p-');
    store.save('plan', pid, { ...plan, name: plan.name.trim() });
    store.toast(id ? 'Training saved' : 'Training created');
    if (id) nav.pop(); else nav.replace({ name: 'plan', id: pid });
  };
  return (
    <>
      <div className="band training" />
      <div className="statusbar-space" />
      <NavHeader title={id ? 'Edit training' : 'New training'} pill={<ContextPill ctx="training" label="Training plan" />} onBack={nav.pop} backIcon="x" right={<button className="link" style={{ width: 40, textAlign: 'right', fontWeight: 600 }} onClick={save}>Save</button>} />
      <div className="content with-footer">
        {err && <div className="error-box">{err}</div>}
        <label className="field"><span>Name</span><input className={`input ${err ? 'err' : ''}`} placeholder="e.g. Push Day A" value={plan.name} onChange={(e) => { set({ name: e.target.value }); setErr(''); }} /></label>
        <label className="field"><span>Description</span><textarea className="input" placeholder="Optional: focus, notes, how to progress…" value={plan.description} onChange={(e) => set({ description: e.target.value })} /></label>
        <div className="field"><span>Planned days</span>
          <div className="daypick">{DAY_SHORT.map((d, i) => <button key={i} className={plan.days.includes(i) ? 'on' : ''} onClick={() => set({ days: plan.days.includes(i) ? plan.days.filter((x) => x !== i) : [...plan.days, i].sort() })}>{d}</button>)}</div>
        </div>
        <div className="card row between">
          <span className="col"><span className="body-m">Rest timer</span><span className="body-s t-muted">Counts down after each set</span></span>
          <span className="row gap-16">{plan.rest > 0 && <MiniStepper value={plan.rest} step={15} decimals={0} label="Rest seconds" onChange={(v) => set({ rest: Math.max(15, v) })} />}<Toggle on={plan.rest > 0} label="Rest timer" onChange={(v) => set({ rest: v ? 90 : 0 })} /></span>
        </div>
        <div className="sec-row"><span className="h3">Exercises · {plan.items.length}</span><button className="link row gap-4" onClick={() => setPicker(true)}><Icon name="plus" size={16} />Add</button></div>
        {plan.items.length ? (
          <div className="list">
            {plan.items.map((it, i) => {
              const ex = store.exMap.get(it.exerciseId);
              return (
                <button key={it.exerciseId + i} className="list-row tap" onClick={() => setEditIdx(i)}>
                  <span className="lead exercise num">{String(i + 1).padStart(2, '0')}</span>
                  <span className="grow col" style={{ minWidth: 0 }}><span className="body-m-strong ellipsis">{ex?.name}</span><span className="body-s t-muted">{setsLabel(it.sets, ex?.type === 'bodyweight')}</span></span>
                  <Icon name="edit" size={18} style={{ color: 'var(--text-muted)' }} />
                </button>
              );
            })}
          </div>
        ) : (
          <button className="card col center gap-8 tap" style={{ padding: 32, border: '1px dashed var(--border-default)', background: 'transparent' }} onClick={() => setPicker(true)}>
            <span className="lead exercise" style={{ width: 48, height: 48, borderRadius: 24, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="plus" /></span>
            <span className="body-m-strong">Add exercises</span>
            <span className="body-s t-muted">Pick from your library of {store.exercises.length}</span>
          </button>
        )}
      </div>
      <div className="footer fade"><Button block glow onClick={save}>{id ? 'Save changes' : 'Create training'}</Button></div>
      {picker && <ExercisePicker onClose={() => setPicker(false)} onPick={(ids) => set({ items: [...plan.items, ...ids.map((eid) => newItem(eid, store))] })} />}
      {editIdx !== null && plan.items[editIdx] && (
        <ItemSheet item={plan.items[editIdx]} index={editIdx} count={plan.items.length} onClose={() => setEditIdx(null)}
          onChange={(it) => set({ items: plan.items.map((x, i) => (i === editIdx ? it : x)) })}
          onRemove={() => { set({ items: plan.items.filter((_, i) => i !== editIdx) }); setEditIdx(null); }}
          onMove={(d) => { const items = [...plan.items]; const j = editIdx + d; [items[editIdx], items[j]] = [items[j], items[editIdx]]; set({ items }); setEditIdx(j); }} />
      )}
    </>
  );
}
