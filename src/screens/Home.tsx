import { useState } from 'react';
import { useStore } from '../store';
import { useNav } from '../nav';
import { useStart } from '../lib/actions';
import { Button, Icon, IconBtn, Sheet, useNow } from '../ui/kit';
import { pctChange, periodRange, inRange, summary, todaysPlan, weekDays, weekStreak } from '../lib/stats';
import { DAY_SHORT } from '../lib/types';
import { clock, dayIndex, dur, fmtDate, num, sessionDuration, sessionSets, sessionVolume, startOfWeek, uid, ymd } from '../lib/util';

export function Home() {
  const store = useStore();
  const nav = useNav();
  const { startPlan, startFree } = useStart();
  const [weightSheet, setWeightSheet] = useState(false);
  const { profile, plans, sessions, active, exMap } = store;
  useNow(30000);

  const now = new Date();
  const tp = todaysPlan(plans);
  const done = weekDays(sessions);
  const plannedDays = new Set(plans.flatMap((p) => p.data.days));
  const wkCount = inRange(sessions, ...periodRange('week')).length;
  const streak = weekStreak(sessions);
  const m = summary(inRange(sessions, ...periodRange('month')));
  const mPrev = summary(inRange(sessions, ...periodRange('month', -1)));
  const volPct = pctChange(m.volume, mPrev.volume);
  const last = sessions[0];
  const today = dayIndex();
  const ws = startOfWeek();

  return (
    <>
      <img className="home-bg" src={import.meta.env.BASE_URL + 'home-bg.jpg'} alt="" />
      <div className="band home" />
      <div className="statusbar-space" />
      <div className="hdr" style={{ paddingTop: 8 }}>
        <div className="grow col gap-4">
          <span className="label-s t-muted">{now.toLocaleDateString('en-GB', { weekday: 'short' })} · {now.getDate()} {now.toLocaleDateString('en-GB', { month: 'short' })}</span>
          <span className="h1 ellipsis">Hi, {profile.name || 'there'}</span>
        </div>
        <IconBtn name="search" label="Search exercises" onClick={() => nav.setTab('exercises')} />
        <IconBtn name="user" label="Profile" onClick={() => nav.push({ name: 'profile' })} />
      </div>
      <div className="content with-nav" style={{ paddingBottom: `calc(var(--nav-h) + var(--sab) + ${active ? 96 : 24}px)` }}>
        {active ? (
          <div className="card lg col gap-16" style={{ boxShadow: 'inset 0 0 0 1px #47d5aa55' }}>
            <div className="row between"><span className="pill" style={{ background: 'var(--accent-subtle)', color: 'var(--accent)' }}><span className="live-dot" style={{ width: 6, height: 6 }} /> Training in progress</span><span className="data-m">{clock(sessionDuration(active.data))}</span></div>
            <div className="display-l">{active.data.name}</div>
            <div className="body-s t-secondary">{sessionSets(active.data)} {sessionSets(active.data) === 1 ? 'set' : 'sets'} done · {active.data.entries.length} {active.data.entries.length === 1 ? 'exercise' : 'exercises'}</div>
            <Button block glow icon="play" onClick={() => nav.push({ name: 'live' })}>Resume training</Button>
          </div>
        ) : tp ? (
          <div className="card lg col gap-16">
            <div className="row between">
              <span className="label-s t-accent">{tp.when === 'Today' ? 'Today’s plan' : tp.when === 'Up next' ? 'Up next' : `Next: ${tp.when}`}</span>
              {tp.when === 'Today' && <span className="tag">Planned</span>}
            </div>
            <button className="col gap-8" style={{ textAlign: 'left' }} onClick={() => nav.push({ name: 'plan', id: tp.plan.id })}>
              <span className="display-l">{tp.plan.data.name}</span>
              <span className="body-s t-secondary">{tp.plan.data.items.length} exercises · ~{estMinutes(tp.plan.data)} min{musclesOf(tp.plan.data, exMap) ? ' · ' + musclesOf(tp.plan.data, exMap) : ''}</span>
            </button>
            <Button block glow icon="play" onClick={() => startPlan(tp.plan.id)} disabled={!tp.plan.data.items.length}>Start training</Button>
          </div>
        ) : (
          <div className="card lg col gap-16">
            <span className="label-s t-accent">Get started</span>
            <div className="h1">Plan your first training</div>
            <div className="body-s t-secondary">Build a training from the exercise library, or just start a free session and add exercises as you go.</div>
            <Button block glow icon="plus" onClick={() => nav.push({ name: 'planEdit' })}>Create training</Button>
          </div>
        )}

        <div className="row gap-8" style={{ alignItems: 'stretch' }}>
          <QuickAction icon="plus" label="Free training" onClick={startFree} />
          <QuickAction icon="import" label="Import" onClick={() => nav.push({ name: 'import' })} />
          <QuickAction icon="scale" label="Log weight" onClick={() => setWeightSheet(true)} />
        </div>

        <div className="card col gap-16">
          <div className="row between">
            <span className="label-s t-secondary">This week</span>
            <span className="row gap-4" style={{ alignItems: 'baseline' }}><span className="data-m">{wkCount}</span><span className="label-s t-muted">of {profile.weekGoal} done</span></span>
          </div>
          <div className="week-dots">
            {DAY_SHORT.map((d, i) => {
              const date = new Date(ws); date.setDate(ws.getDate() + i);
              const cls = done.has(i) ? 'done' : i === today ? 'today' : plannedDays.has(i) && i > today ? 'planned' : '';
              return (
                <div className="d" key={i}>
                  <div className={`c ${cls}`}>{done.has(i) ? <Icon name="check" size={16} /> : date.getDate()}</div>
                  <span className="label-s t-muted">{d}</span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="row gap-8" style={{ alignItems: 'stretch' }}>
          <button className="card grow col gap-8 tap" style={{ textAlign: 'left' }} onClick={() => { nav.setStatsTab('Overview'); nav.setTab('stats'); }}>
            <span className="label-s t-secondary">Streak</span>
            <span className="row gap-4" style={{ alignItems: 'baseline' }}><span className="data-l">{streak}</span><span className="label-s t-muted">week{streak === 1 ? '' : 's'}</span></span>
          </button>
          <button className="card grow col gap-8 tap" style={{ textAlign: 'left' }} onClick={() => { nav.setStatsTab('Overview'); nav.setTab('stats'); }}>
            <span className="row gap-8 between"><span className="label-s t-secondary">Volume in t · {now.toLocaleString('en', { month: 'short' })}</span>{volPct !== null && volPct !== 0 && <span className={`tag ${volPct > 0 ? 'mint' : 'danger'}`}>{volPct > 0 ? '+' : ''}{volPct}%</span>}</span>
            <span className="data-l">{num(m.volume / 1000, 1)}</span>
          </button>
        </div>

        <div className="sec-row"><span className="h3">Last training</span>{sessions.length > 0 && <button className="link" onClick={() => { nav.setStatsTab('History'); nav.setTab('stats'); }}>See all</button>}</div>
        {last ? (
          <button className="list-row tap" onClick={() => nav.push({ name: 'sessionDetail', id: last.id })}>
            <span className="lead training"><Icon name="clipboard" size={20} /></span>
            <span className="grow col" style={{ minWidth: 0 }}>
              <span className="body-m-strong ellipsis">{last.data.name}</span>
              <span className="body-s t-muted">{fmtDate(last.data.startedAt)} · {dur(sessionDuration(last.data))} · {sessionSets(last.data)} sets</span>
            </span>
            <span className="data-m t-accent">{num(sessionVolume(last.data) / 1000, 2)} t</span>
            <Icon name="chevron-right" size={18} style={{ color: 'var(--text-muted)' }} />
          </button>
        ) : (
          <div className="card body-s t-muted">Your finished trainings will show up here.</div>
        )}
      </div>
      {weightSheet && <WeightSheet onClose={() => setWeightSheet(false)} />}
    </>
  );
}

function QuickAction({ icon, label, onClick }: { icon: 'plus' | 'import' | 'scale'; label: string; onClick: () => void }) {
  return (
    <button className="card grow col gap-8 tap" style={{ textAlign: 'left', padding: 16 }} onClick={onClick}>
      <span className="lead" style={{ width: 40, height: 40, borderRadius: 20, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--accent-subtle)', color: 'var(--accent)' }}><Icon name={icon} size={20} /></span>
      <span className="body-s-strong">{label}</span>
    </button>
  );
}

export function WeightSheet({ onClose }: { onClose: () => void }) {
  const store = useStore();
  const lastW = store.weights[0]?.data.kg;
  const [val, setVal] = useState(lastW ? String(lastW) : '');
  const [date, setDate] = useState(ymd());
  const save = () => {
    const kg = parseFloat(val.replace(',', '.'));
    if (!kg || kg < 20 || kg > 400) return;
    const existing = store.weights.find((w) => w.data.date === date);
    store.save('bodyweight', existing?.id || uid('bw-'), { date, kg });
    store.toast('Body weight saved'); onClose();
  };
  return (
    <Sheet onClose={onClose} title="Log body weight">
      <label className="field"><span>Weight in kg</span><input className="input" inputMode="decimal" autoFocus placeholder="e.g. 78.4" value={val} onChange={(e) => setVal(e.target.value)} style={{ fontFamily: 'var(--f-mono)', fontSize: 22, height: 64 }} /></label>
      <label className="field"><span>Date</span><input className="input" type="date" value={date} max={ymd()} onChange={(e) => setDate(e.target.value)} /></label>
      {lastW && <div className="body-s t-muted">Last entry: {lastW} kg on {store.weights[0].data.date}</div>}
      <Button block glow onClick={save} disabled={!parseFloat(val)}>Save</Button>
    </Sheet>
  );
}

export function estMinutes(p: { items: { sets: unknown[] }[]; rest: number }) {
  const sets = p.items.reduce((a, i) => a + Math.max(1, i.sets.length), 0);
  return Math.max(5, Math.round((sets * (45 + (p.rest || 60))) / 60 / 5) * 5);
}
export function musclesOf(p: { items: { exerciseId: string }[] }, exMap: Map<string, { muscles: string[] }>) {
  const s = new Set<string>(); for (const i of p.items) { const m = exMap.get(i.exerciseId)?.muscles[0]; if (m) s.add(m); }
  return [...s].slice(0, 3).join(', ');
}
