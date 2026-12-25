import { useMemo, useState } from 'react';
import { useStore } from '../store';
import { useNav } from '../nav';
import { BarChart, Button, Confirm, Empty, Icon, IconBtn, LargeHeader, Lead, LineChart, Row, SearchField, Section, Seg, Sheet, Stat } from '../ui/kit';
import { FilterSheet } from '../ui/FilterSheet';
import { EntrySheet } from '../ui/EntrySheet';
import { matches } from './Exercises';
import { bestStreak, fastestMuscle, gains, inRange, muscleSplit, pctChange, periodRange, perWeek, personalRecords, prevToDate, summary, weekStreak, type Gain } from '../lib/stats';
import { BODY_PARTS, DAY_SHORT, MUSCLE_FILTERS } from '../lib/types';
import { dayIndex, dur, fmtDate, fmtShort, hm, isoWeek, monthName, num, relDay, sameDay, sessionDuration, sessionVolume, startOfWeek } from '../lib/util';

const TABS = ['Overview', 'Body', 'Progress', 'Exercises', 'History'];
const signed = (v: number, d = 1) => (v === 0 ? '±0' : `${v > 0 ? '+' : '−'}${num(Math.abs(v), d)}`);
const gainText = (g: Gain) => (g.diff > 0 ? `+${num(g.diff, 2)} ${g.unit}` : '=');

export function Stats() {
  const nav = useNav();
  const tab = TABS.includes(nav.statsTab) ? nav.statsTab : 'Overview';
  return (
    <>
      <div className="band stats" />
      <div className="statusbar-space" />
      <LargeHeader ctx="stats" title="Statistics" tight right={<IconBtn name="calendar" label="Training calendar" onClick={() => nav.setStatsTab('History')} />} />
      <div className="tabs" role="tablist">{TABS.map((t) => <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? 'on' : ''} onClick={() => nav.setStatsTab(t)}>{t}</button>)}</div>
      <div className="content with-nav stats" key={tab}>
        {tab === 'Overview' && <Overview />}
        {tab === 'Body' && <Body />}
        {tab === 'Progress' && <Progress />}
        {tab === 'Exercises' && <ExerciseStats />}
        {tab === 'History' && <History />}
      </div>
    </>
  );
}

function Overview() {
  const { sessions, exMap, profile } = useStore();
  const [period, setPeriod] = useState<'week' | 'month' | 'year'>('month');
  const cur = inRange(sessions, ...periodRange(period));
  const prev = inRange(sessions, ...prevToDate(period));
  const a = summary(cur), b = summary(prev);
  const dCount = a.count - b.count; const vPct = pctChange(a.volume, b.volume);
  const weeks = perWeek(sessions, 6);
  const split = muscleSplit(cur, exMap); const top = split[0]?.pct || 1;
  const prevName = period === 'week' ? 'last week' : period === 'month' ? monthName((new Date().getMonth() + 11) % 12) : String(new Date().getFullYear() - 1);
  const volume = a.volume >= 1000 || !a.volume ? { v: num(a.volume / 1000, a.volume >= 100000 ? 0 : 1), u: 't' } : { v: num(a.volume, 0), u: 'kg' };
  if (!sessions.length) return <Empty ctx="stats" title="No data yet" text="Finish your first training and your statistics will appear here." />;
  return (
    <>
      <Seg label="Period" value={period} onChange={setPeriod} options={[{ id: 'week', label: 'Week' }, { id: 'month', label: 'Month' }, { id: 'year', label: 'Year' }]} />
      <div className="row stretch gap-10">
        <Stat label="Trainings" value={String(a.count)} tag={b.count ? `${signed(dCount, 0)} vs ${prevName}` : undefined} tagTone={dCount > 0 ? 'mint' : ''} />
        <Stat label="Volume" value={volume.v} unit={volume.u} tag={vPct !== null && b.volume ? `${signed(vPct, 0)}%` : undefined} tagTone={vPct && vPct > 0 ? 'mint' : ''} />
      </div>
      <div className="row stretch gap-10">
        <Stat label="Time trained" value={hm(a.time)} unit="h" tag={a.count ? `${dur(a.avg)} avg` : undefined} tagTone="" />
        <Stat label="Streak" value={String(weekStreak(sessions))} unit={weekStreak(sessions) === 1 ? 'week' : 'weeks'} tag={`Best ${bestStreak(sessions)}`} tagTone="" />
      </div>
      <div className="card col" style={{ gap: 14 }}>
        <div className="row between label-s t-muted"><span>Trainings per week</span><span>Goal {profile.weekGoal}</span></div>
        <BarChart goal={profile.weekGoal} bars={weeks.map((w, i) => ({ label: 'W' + isoWeek(w.start), value: w.count, hi: i === weeks.length - 1 }))} />
      </div>
      <div className="card col gap-12">
        <span className="body-m-strong">Most trained muscles</span>
        {split.length ? split.slice(0, 6).map((m) => (
          <div key={m.name} className="col gap-6">
            <div className="row between"><span className="label-m">{m.name}</span><span className="label-s t-muted">{m.pct}%</span></div>
            <div className="bar-track"><i style={{ width: `${(m.pct / top) * 93.4}%` }} /></div>
          </div>
        )) : <span className="body-s t-muted">No trainings in this period.</span>}
      </div>
    </>
  );
}

function Body() {
  const store = useStore();
  const [entry, setEntry] = useState<string | null>(null);
  const [log, setLog] = useState<string | null>(null); // 'weight' or a body part
  const w = store.weights;
  const pts = [...w].reverse().slice(-60).map((x) => ({ x: new Date(x.data.date).getTime(), y: x.data.kg, label: fmtShort(x.data.date) }));
  const month = w.filter((x) => Date.now() - new Date(x.data.date).getTime() <= 30.5 * 86400000);
  const ref = w.length > 1 ? (month.length > 1 ? month[month.length - 1] : w[1]) : null;
  const change = ref ? Math.round((w[0].data.kg - ref.data.kg) * 10) / 10 : 0;
  const parts = BODY_PARTS.filter((p, i) => i < 4 || store.measures.some((m) => m.data.part === p));
  return (
    <>
      <div className="card col gap-12">
        <button className="row between" style={{ alignItems: 'flex-start', textAlign: 'left', width: '100%' }} onClick={() => (w.length ? setLog('weight') : setEntry('weight'))} aria-label={w.length ? 'All body weight entries' : 'Log body weight'}>
          <span className="col gap-2"><span className="label-s t-muted">Body weight</span><span className="row gap-4" style={{ alignItems: 'baseline' }}><span className="data-xl">{w[0] ? num(w[0].data.kg, 1) : '–'}</span><span className="label-m t-muted">kg</span></span></span>
          {ref && <span className={`tag ${change ? 'mint' : ''}`}>{signed(change)} kg · {month.length > 1 ? '30 days' : `since ${fmtShort(ref.data.date)}`}</span>}
        </button>
        {w.length > 1 ? <LineChart points={pts} height={90} unit=" kg" label="Body weight" /> : <span className="body-s t-muted">{w.length ? 'Log your weight again to see a trend.' : 'Log your weight to see how it changes.'}</span>}
      </div>
      <Section title="Measurements" right={<button className="link" onClick={() => setEntry('weight')}><Icon name="plus" size={14} />Add</button>} />
      <div className="list">
        {parts.map((p) => {
          const h = store.measures.filter((m) => m.data.part === p); const d = h.length > 1 ? Math.round((h[0].data.cm - h[1].data.cm) * 10) / 10 : null;
          return <Row key={p} lead={<Lead icon="ruler" />} title={p} sub={h[0] ? `Updated ${fmtShort(h[0].data.date)}` : 'Not measured yet'} onClick={() => (h.length ? setLog(p) : setEntry(p))}
            right={h[0] ? <><span className="data-m">{num(h[0].data.cm, 1)} cm</span>{d !== null && <span className="tag">{d === 0 ? '±0' : `${d > 0 ? '+' : '−'}${Math.abs(d).toFixed(1)}`}</span>}</> : <Icon name="plus" size={18} className="t-accent" />} />;
        })}
      </div>
      {entry && <EntrySheet focus={entry} onClose={() => setEntry(null)} />}
      {log && <LogSheet what={log} onClose={() => setLog(null)} onAdd={() => { setEntry(log); setLog(null); }} />}
    </>
  );
}

/** Every entry for body weight or one body part, with delete. */
function LogSheet({ what, onClose, onAdd }: { what: string; onClose: () => void; onAdd: () => void }) {
  const store = useStore();
  const [del, setDel] = useState<string | null>(null);
  const weight = what === 'weight'; const unit = weight ? 'kg' : 'cm';
  const rows = weight ? store.weights.map((x) => ({ id: x.id, date: x.data.date, v: x.data.kg })) : store.measures.filter((m) => m.data.part === what).map((x) => ({ id: x.id, date: x.data.date, v: x.data.cm }));
  return (
    <Sheet onClose={onClose} title={weight ? 'Body weight' : what} tag={<span className="tag">{rows.length} {rows.length === 1 ? 'entry' : 'entries'}</span>}>
      {rows.length > 1 && <LineChart points={[...rows].reverse().map((r) => ({ x: new Date(r.date).getTime(), y: r.v, label: fmtShort(r.date) }))} unit={` ${unit}`} label={weight ? 'Body weight' : what} />}
      <div className="list">{rows.map((r) => <div key={r.id} className="set-row" style={{ background: 'var(--bg-raised)' }}><span className="body-s t-secondary grow">{fmtDate(r.date + 'T12:00:00', true)}</span><span className="data-m">{num(r.v, 1)} {unit}</span><button className="hit chev" aria-label="Delete entry" onClick={() => setDel(r.id)}><Icon name="x" size={16} /></button></div>)}</div>
      <div className="sheet-foot"><Button block glow icon="plus" onClick={onAdd}>New entry</Button></div>
      {del && <Confirm title="Delete this entry?" onClose={() => setDel(null)} onConfirm={() => store.remove(weight ? 'bodyweight' : 'measure', del)} />}
    </Sheet>
  );
}

function Progress() {
  const { sessions, exercises, exMap } = useStore();
  const nav = useNav();
  const [view, setView] = useState<'gains' | 'records'>('gains');
  const list = useMemo(() => [...gains(exercises, sessions).values()].filter((g) => g.diff > 0).sort((a, b) => (a.unit === 'kg' ? 0 : 1) - (b.unit === 'kg' ? 0 : 1) || b.diff - a.diff), [exercises, sessions]);
  const records = useMemo(() => exercises.map((e) => ({ e, r: personalRecords(e.id, sessions, e.data)[0] })).filter((x) => x.r).sort((a, b) => (a.r.date < b.r.date ? 1 : -1)), [exercises, sessions]);
  const muscle = useMemo(() => fastestMuscle(sessions, exMap), [sessions, exMap]);
  if (!sessions.length) return <Empty ctx="stats" icon="trend" title="No progress yet" text="Log a few trainings to see how your lifts develop." />;
  const insight = muscle ? { title: `${muscle.name} is growing fastest`, text: `+${muscle.pct}% volume in the last 3 months` } : list[0] ? { title: `${list[0].name} is improving most`, text: `${gainText(list[0])} in the last 3 months` } : null;
  return (
    <>
      <Seg label="View" value={view} onChange={setView} options={[{ id: 'gains', label: 'Biggest gains' }, { id: 'records', label: 'Records' }]} />
      {view === 'gains' ? (
        <>
          {insight && (
            <div className="card row gap-12" style={{ background: 'var(--accent-subtle)' }}>
              <span className="lead" style={{ width: 40, height: 40, background: 'var(--accent)', color: 'var(--text-on-accent)' }}><Icon name="trend" size={20} /></span>
              <span className="row-text"><span className="body-m-strong">{insight.title}</span><span className="body-s t-secondary">{insight.text}</span></span>
            </div>
          )}
          <Section title="Last 3 months" />
          {list.length ? <div className="list">{list.slice(0, 10).map((g, i) => <Row key={g.id} lead={<Lead>{String(i + 1).padStart(2, '0')}</Lead>} title={g.name} sub={`${num(g.from, 2)} → ${num(g.to, 2)} ${g.unit}`} right={<span className="data-m t-accent">{gainText(g)}</span>} onClick={() => nav.push({ name: 'exerciseProgress', id: g.id })} />)}</div>
            : <div className="card body-s t-muted">No gains yet in this time. Repeat an exercise with more weight or more reps and it shows up here.</div>}
        </>
      ) : <div className="list">{records.map(({ e, r }) => <Row key={e.id} lead={<Lead icon="trophy" tone="stats" />} title={e.data.name} sub={r.text} right={<span className="label-s t-muted">{fmtShort(r.date)}</span>} onClick={() => nav.push({ name: 'exerciseProgress', id: e.id })} />)}</div>}
    </>
  );
}

function ExerciseStats() {
  const { sessions, exercises } = useStore();
  const nav = useNav();
  const [q, setQ] = useState(''); const [group, setGroup] = useState('All'); const [sort, setSort] = useState('Last trained'); const [filter, setFilter] = useState(false);
  const rows = useMemo(() => {
    const g = gains(exercises, sessions); const order: string[] = [];
    for (const s of sessions) for (const e of s.data.entries) if (!order.includes(e.exerciseId)) order.push(e.exerciseId);
    return order.map((id) => exercises.find((e) => e.id === id)).filter((e) => !!e).map((e) => ({ e, g: g.get(e.id), r: personalRecords(e.id, sessions, e.data)[0] }));
  }, [exercises, sessions]);
  if (!rows.length) return <Empty ctx="exercise" title="No exercises logged yet" text="Every exercise you train gets its own statistics here." />;
  const list = rows.filter(({ e }) => matches(e, q, group));
  if (sort === 'Name') list.sort((a, b) => a.e.data.name.localeCompare(b.e.data.name));
  if (sort === 'Biggest gain') list.sort((a, b) => (b.g?.diff || 0) - (a.g?.diff || 0));
  return (
    <>
      <SearchField placeholder="Search an exercise" value={q} onChange={setQ} onFilter={() => setFilter(true)} filtered={group !== 'All' || sort !== 'Last trained'} />
      <div className="list">
        {list.map(({ e, g, r }) => <Row key={e.id} lead={<Lead icon="dumbbell" tone="exercise" photo={e.data.photo} />} title={e.data.name} sub={r ? `Record ${r.text}` : ''} right={g && <span className={`data-m ${g.diff > 0 ? 't-accent' : 't-muted'}`}>{gainText(g)}</span>} chevron onClick={() => nav.push({ name: 'exerciseProgress', id: e.id })} />)}
        {!list.length && <Empty ctx="exercise" title="No exercises found" text="Try another name or filter." />}
      </div>
      {filter && <FilterSheet onClose={() => setFilter(false)} onClear={() => { setGroup('All'); setSort('Last trained'); }} result={`Show ${list.length} exercise${list.length === 1 ? '' : 's'}`} groups={[
        { label: 'Sort by', options: ['Last trained', 'Biggest gain', 'Name'], value: [sort], onChange: (v) => setSort(v[0]) },
        { label: 'Muscle group', options: ['All', ...MUSCLE_FILTERS.map((m) => m.label)], value: [group], onChange: (v) => setGroup(v[0]) },
      ]} />}
    </>
  );
}

const LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
function History() {
  const { sessions } = useStore();
  const nav = useNav();
  const today = new Date();
  const [month, setMonth] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1));
  const [sel, setSel] = useState<number | null>(null);
  const next = new Date(month.getFullYear(), month.getMonth() + 1, 1);
  const count = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const inMonth = inRange(sessions, month, next);
  const isCur = next > today;
  const done = new Set(inMonth.map((s) => new Date(s.data.startedAt).getDate()));
  const move = (d: number) => { setSel(null); setMonth(new Date(month.getFullYear(), month.getMonth() + d, 1)); };
  const row = (s: (typeof sessions)[number]) => <Row key={s.id} lead={<Lead icon="clipboard" tone="training" />} title={s.data.name} sub={`${sameDay(new Date(s.data.startedAt), today) ? 'Today' : fmtDate(s.data.startedAt)} · ${dur(sessionDuration(s.data))} · ${num(sessionVolume(s.data), 0)} kg`} chevron onClick={() => nav.push({ name: 'sessionDetail', id: s.id })} />;
  const wk = startOfWeek();
  const week = inRange(sessions, wk, new Date(wk.getTime() + 7 * 86400000 + 3600000)); const earlier = inMonth.filter((s) => new Date(s.data.startedAt) < wk);
  const daySel = sel ? inMonth.filter((s) => new Date(s.data.startedAt).getDate() === sel) : [];
  return (
    <>
      <div className="card col gap-10">
        <div className="row between"><span className="body-m-strong">{LONG[month.getMonth()]} {month.getFullYear()}</span><div className="row gap-8"><IconBtn sm name="chevron-left" label="Previous month" onClick={() => move(-1)} /><IconBtn sm name="chevron-right" label="Next month" onClick={() => !isCur && move(1)} style={isCur ? { opacity: 0.4 } : undefined} /></div></div>
        <div className="cal">
          {DAY_SHORT.map((d, i) => <span key={i}>{d}</span>)}
          {Array.from({ length: dayIndex(month) }, (_, i) => <span key={'s' + i} />)}
          {Array.from({ length: count }, (_, i) => {
            const d = new Date(month.getFullYear(), month.getMonth(), i + 1); const has = done.has(i + 1);
            const cls = `${d > today ? 'future' : ''} ${has ? 'done' : ''} ${sameDay(d, today) ? 'today' : ''} ${sel === i + 1 ? 'sel' : ''}`;
            return has ? <button key={i} className={cls} aria-label={`${i + 1} ${LONG[month.getMonth()]}, trained`} aria-pressed={sel === i + 1} onClick={() => setSel(sel === i + 1 ? null : i + 1)}>{i + 1}</button> : <div key={i} className={cls}>{i + 1}</div>;
          })}
        </div>
      </div>
      {sel ? <><Section title={fmtDate(new Date(month.getFullYear(), month.getMonth(), sel, 12).toISOString())} right={<button className="link" onClick={() => setSel(null)}>Show all</button>} /><div className="list">{daySel.map(row)}</div></>
        : isCur ? (
          <>
            {week.length > 0 && <><Section title="This week" /><div className="list">{week.map(row)}</div></>}
            {earlier.length > 0 && <><Section title="Earlier this month" /><div className="list">{earlier.map(row)}</div></>}
            {!week.length && !earlier.length && <Empty ctx="training" icon="calendar" title="No trainings this month" text={sessions[0] ? `Your last one was ${relDay(sessions[0].data.startedAt).toLowerCase()}.` : 'Every finished training is saved here.'} />}
          </>
        ) : inMonth.length ? <><Section title={LONG[month.getMonth()]} right={<span className="label-s t-accent">{inMonth.length}</span>} /><div className="list">{inMonth.map(row)}</div></> : <Empty ctx="training" icon="calendar" title={`No trainings in ${LONG[month.getMonth()]}`} />}
    </>
  );
}
