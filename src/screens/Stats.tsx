import { useMemo, useState } from 'react';
import { useStore } from '../store';
import { useNav } from '../nav';
import { BarChart, Button, Confirm, Empty, Icon, IconBtn, LargeHeader, LineChart } from '../ui/kit';
import { WeightSheet } from './Home';
import { bestStreak, exerciseHistory, inRange, muscleSplit, pctChange, periodRange, perWeek, summary, weekStreak } from '../lib/stats';
import { dur, fmtDate, fmtShort, hm, isoWeek, monthName, num, sessionDuration, sessionSets, sessionVolume } from '../lib/util';

const TABS = ['Overview', 'Body', 'Progress', 'History'];

export function Stats() {
  const nav = useNav();
  const tab = TABS.includes(nav.statsTab) ? nav.statsTab : 'Overview';
  return (
    <>
      <div className="band stats" />
      <div className="statusbar-space" />
      <LargeHeader ctx="stats" title="Statistics" />
      <div className="tabs">{TABS.map((t) => <button key={t} className={tab === t ? 'on' : ''} onClick={() => nav.setStatsTab(t)}>{t}</button>)}</div>
      <div className="content with-nav">
        {tab === 'Overview' && <Overview />}
        {tab === 'Body' && <Body />}
        {tab === 'Progress' && <Progress />}
        {tab === 'History' && <History />}
      </div>
    </>
  );
}

function Overview() {
  const { sessions, exMap, profile } = useStore();
  const [period, setPeriod] = useState<'week' | 'month' | 'year'>('month');
  const cur = inRange(sessions, ...periodRange(period));
  const prev = inRange(sessions, ...periodRange(period, -1));
  const a = summary(cur), b = summary(prev);
  const dCount = a.count - b.count;
  const vPct = pctChange(a.volume, b.volume);
  const weeks = perWeek(sessions, 6);
  const split = muscleSplit(cur, exMap);
  const prevName = period === 'week' ? 'last week' : period === 'month' ? 'vs ' + monthName((new Date().getMonth() + 11) % 12) : 'last year';
  if (!sessions.length) return <Empty ctx="stats" title="No data yet" text="Finish your first training and your statistics will appear here." />;
  return (
    <>
      <div className="seg stats">{(['week', 'month', 'year'] as const).map((p) => <button key={p} className={period === p ? 'on' : ''} onClick={() => setPeriod(p)}>{p[0].toUpperCase() + p.slice(1)}</button>)}</div>
      <div className="row gap-8" style={{ alignItems: 'stretch' }}>
        <Tile label="Trainings" value={String(a.count)} tag={dCount ? `${dCount > 0 ? '+' : ''}${dCount} ${prevName}` : undefined} up={dCount > 0} />
        <Tile label="Volume" value={num(a.volume / 1000, 1)} unit="t" tag={vPct ? `${vPct > 0 ? '+' : ''}${vPct}%` : undefined} up={(vPct || 0) > 0} />
      </div>
      <div className="row gap-8" style={{ alignItems: 'stretch' }}>
        <Tile label="Time trained" value={hm(a.time)} unit="h" tag={a.count ? `${dur(a.avg)} avg` : undefined} neutral />
        <Tile label="Streak" value={String(weekStreak(sessions))} unit="weeks" tag={`Best ${bestStreak(sessions)}`} neutral />
      </div>
      <div className="card col gap-16">
        <div className="row between"><span className="body-m-strong">Trainings per week</span><span className="label-s t-muted">Goal {profile.weekGoal}</span></div>
        <BarChart color="var(--ctx-stats)" goal={profile.weekGoal} bars={weeks.map((w, i) => ({ label: 'W' + isoWeek(w.start), value: w.count, hi: i === weeks.length - 1 }))} />
      </div>
      <div className="card col gap-16">
        <span className="body-m-strong">Most trained muscles</span>
        {split.length ? split.slice(0, 6).map((m) => (
          <div key={m.name} className="col gap-8">
            <div className="row between"><span className="body-s">{m.name}</span><span className="label-s t-muted">{m.sets} sets · {m.pct}%</span></div>
            <div className="bar-track"><i style={{ width: `${m.pct}%`, background: 'var(--ctx-stats)' }} /></div>
          </div>
        )) : <span className="body-s t-muted">No trainings in this period.</span>}
      </div>
    </>
  );
}

function Tile({ label, value, unit, tag, up, neutral }: { label: string; value: string; unit?: string; tag?: string; up?: boolean; neutral?: boolean }) {
  return (
    <div className="card grow col gap-8" style={{ minWidth: 0 }}>
      <span className="label-s t-secondary">{label}</span>
      <span className="row gap-4" style={{ alignItems: 'baseline' }}><span className="data-l">{value}</span>{unit && <span className="label-s t-muted">{unit}</span>}</span>
      {tag && <span className={`tag ${neutral ? '' : up ? 'mint' : 'danger'}`} style={{ alignSelf: 'flex-start' }}>{tag}</span>}
    </div>
  );
}

function Body() {
  const store = useStore();
  const [sheet, setSheet] = useState(false);
  const [del, setDel] = useState<string | null>(null);
  const w = store.weights;
  const pts = [...w].reverse().slice(-60).map((x) => ({ x: new Date(x.data.date).getTime(), y: x.data.kg, label: fmtShort(x.data.date) }));
  const change = w.length > 1 ? Math.round((w[0].data.kg - w[w.length - 1].data.kg) * 10) / 10 : 0;
  return (
    <>
      <div className="row gap-8" style={{ alignItems: 'stretch' }}>
        <Tile label="Current" value={w[0] ? num(w[0].data.kg, 1) : '–'} unit={w[0] ? 'kg' : ''} />
        <Tile label="Change" value={w.length > 1 ? `${change > 0 ? '+' : ''}${change}` : '–'} unit={w.length > 1 ? 'kg' : ''} tag={w.length > 1 ? `since ${fmtShort(w[w.length - 1].data.date)}` : undefined} neutral />
      </div>
      <div className="card col gap-16">
        <span className="body-m-strong">Body weight</span>
        <LineChart points={pts} unit=" kg" color="var(--ctx-stats)" />
      </div>
      <Button block variant="secondary" icon="plus" onClick={() => setSheet(true)}>Log body weight</Button>
      {w.length > 0 && <div className="sec-row"><span className="h3">Entries</span></div>}
      <div className="list">
        {w.slice(0, 30).map((x) => (
          <div key={x.id} className="list-row" style={{ minHeight: 56 }}>
            <span className="lead stats"><Icon name="scale" size={18} /></span>
            <span className="grow body-m">{fmtDate(x.data.date + 'T12:00:00', true)}</span>
            <span className="data-m">{num(x.data.kg, 1)} kg</span>
            <button aria-label="Delete entry" style={{ color: 'var(--text-muted)', padding: 4 }} onClick={() => setDel(x.id)}><Icon name="x" size={16} /></button>
          </div>
        ))}
      </div>
      {sheet && <WeightSheet onClose={() => setSheet(false)} />}
      {del && <Confirm title="Delete this entry?" onClose={() => setDel(null)} onConfirm={() => store.remove('bodyweight', del)} />}
    </>
  );
}

function Progress() {
  const { sessions, exercises } = useStore();
  const nav = useNav();
  const rows = useMemo(() => exercises.map((e) => {
    const h = exerciseHistory(e.id, sessions);
    if (!h.length) return null;
    const bw = e.data.type === 'bodyweight';
    const val = (x: typeof h[number]) => (bw ? Math.max(...x.sets.map((s) => s.r)) : x.best.w);
    const first = val(h[h.length - 1]), last = val(h[0]);
    const pts = [...h].reverse().map((x) => ({ x: new Date(x.date).getTime(), y: val(x) }));
    return { e, h, bw, first, last, pts };
  }).filter(Boolean).sort((a, b) => b!.h.length - a!.h.length) as { e: (typeof exercises)[number]; h: unknown[]; bw: boolean; first: number; last: number; pts: { x: number; y: number }[] }[], [exercises, sessions]);
  if (!rows.length) return <Empty ctx="stats" icon="trend" title="No progress yet" text="Log a few trainings to see how your lifts develop." />;
  return (
    <div className="list">
      {rows.map(({ e, h, bw, first, last, pts }) => {
        const d = Math.round((last - first) * 100) / 100;
        return (
          <button key={e.id} className="card col gap-16 tap" style={{ textAlign: 'left' }} onClick={() => nav.push({ name: 'exercise', id: e.id })}>
            <div className="row gap-16">
              <span className="lead exercise" style={{ width: 40, height: 40, borderRadius: 20, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="dumbbell" size={18} /></span>
              <span className="grow col" style={{ minWidth: 0 }}><span className="body-m-strong ellipsis">{e.data.name}</span><span className="body-s t-muted">{h.length} sessions · now {num(last, 2)}{bw ? ' reps' : ' kg'}</span></span>
              {d !== 0 && <span className={`tag ${d > 0 ? 'mint' : 'danger'}`}>{d > 0 ? '+' : ''}{d}{bw ? '' : ' kg'}</span>}
            </div>
            {pts.length > 1 && <Spark pts={pts} />}
          </button>
        );
      })}
    </div>
  );
}

function Spark({ pts }: { pts: { x: number; y: number }[] }) {
  const W = 300, H = 36;
  const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${((p.x - x0) / (x1 - x0 || 1)) * W},${H - 4 - ((p.y - y0) / (y1 - y0 || 1)) * (H - 8)}`).join(' ');
  return <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H} preserveAspectRatio="none"><path d={d} fill="none" stroke="var(--ctx-exercise)" strokeWidth="2" vectorEffect="non-scaling-stroke" /></svg>;
}

function History() {
  const { sessions } = useStore();
  const nav = useNav();
  if (!sessions.length) return <Empty ctx="stats" icon="calendar" title="No trainings yet" text="Every finished training is saved here." />;
  const groups: { key: string; list: typeof sessions }[] = [];
  for (const s of sessions) {
    const d = new Date(s.data.startedAt); const key = `${monthName(d.getMonth())} ${d.getFullYear()}`;
    if (!groups.length || groups[groups.length - 1].key !== key) groups.push({ key, list: [] });
    groups[groups.length - 1].list.push(s);
  }
  return (
    <>
      {groups.map((g) => (
        <div key={g.key} className="col gap-8">
          <div className="sec-row"><span className="h3">{g.key}</span><span className="label-s t-muted">{g.list.length} training{g.list.length === 1 ? "" : "s"}</span></div>
          <div className="list">
            {g.list.map((s) => (
              <button key={s.id} className="list-row tap" onClick={() => nav.push({ name: 'sessionDetail', id: s.id })}>
                <span className="lead training"><Icon name="clipboard" size={20} /></span>
                <span className="grow col" style={{ minWidth: 0 }}><span className="body-m-strong ellipsis">{s.data.name}</span><span className="body-s t-muted">{fmtDate(s.data.startedAt)} · {dur(sessionDuration(s.data))} · {sessionSets(s.data)} sets</span></span>
                <span className="data-m t-accent">{num(sessionVolume(s.data) / 1000, 2)} t</span>
              </button>
            ))}
          </div>
        </div>
      ))}
    </>
  );
}

export { IconBtn };
