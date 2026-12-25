import { useState } from 'react';
import { useStore } from '../store';
import { useNav } from '../nav';
import { useStart } from '../lib/actions';
import { Button, Icon, IconBtn, useNow } from '../ui/kit';
import { EntrySheet } from '../ui/EntrySheet';
import { pctChange, periodRange, inRange, plannedDays, prevToDate, summary, todaysPlan, weekDays, weekStreak } from '../lib/stats';
import { DAY_SHORT, type Plan } from '../lib/types';
import { clock, dayIndex, num, restFor, sessionDuration, sessionSets, startOfWeek } from '../lib/util';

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
  const wkCount = inRange(sessions, ...periodRange('week')).length;
  const streak = weekStreak(sessions);
  const m = summary(inRange(sessions, ...periodRange('month')));
  const mPrev = summary(inRange(sessions, ...prevToDate('month')));
  const volPct = pctChange(m.volume, mPrev.volume);
  const today = dayIndex();
  const ws = startOfWeek();
  const planned = new Set(plans.flatMap((p) => plannedDays(p.data, ws)));

  return (
    <>
      <img className="home-bg" src={import.meta.env.BASE_URL + 'home-bg.jpg'} alt="" />
      <div className="band home" />
      <div className="statusbar-space" />
      <div className="hdr-home">
        <div className="grow col gap-4">
          <span className="label-s t-muted">{now.toLocaleDateString('en-GB', { weekday: 'short' })} · {now.getDate()} {now.toLocaleDateString('en-GB', { month: 'short' })}</span>
          <span className="h1 ellipsis">Hi, {profile.name || 'there'}</span>
        </div>
        <IconBtn name="search" label="Search exercises" onClick={() => nav.setTab('exercises')} />
        <IconBtn name="user" label="Profile" onClick={() => nav.push({ name: 'profile' })} />
      </div>
      <div className="content home">
        {active ? (
          <div className="card lg lift col gap-16" style={{ boxShadow: 'inset 0 0 0 1px #47d5aa55, 0 16px 40px -8px #04050899' }}>
            <div className="row between"><span className="pill" style={{ background: 'var(--accent-subtle)', color: 'var(--accent)' }}><span className="live-dot" style={{ width: 6, height: 6 }} /> Training in progress</span><span className="data-m">{clock(sessionDuration(active.data))}</span></div>
            <div className="display-l">{active.data.name}</div>
            <div className="body-s t-secondary">{sessionSets(active.data)} {sessionSets(active.data) === 1 ? 'set' : 'sets'} done · {active.data.entries.length} {active.data.entries.length === 1 ? 'exercise' : 'exercises'}</div>
            <Button block glow icon="play" onClick={() => nav.push({ name: 'live' })}>Resume training</Button>
          </div>
        ) : tp ? (
          <div className="card lg lift col gap-16">
            <div className="row between">
              <span className="label-s t-accent">{tp.when === 'Today' ? 'Today’s plan' : tp.when === 'Up next' ? 'Up next' : `Next: ${tp.when}`}</span>
            </div>
            <button className="col gap-16" style={{ textAlign: 'left' }} onClick={() => nav.push({ name: 'plan', id: tp.plan.id })}>
              <span className="display-l" style={{ overflowWrap: 'anywhere' }}>{tp.plan.data.name}</span>
              <span className="body-s t-secondary ellipsis" style={{ maxWidth: '100%' }}>{tp.plan.data.items.length} exercises · ~{estMinutes(tp.plan.data)} min{musclesOf(tp.plan.data, exMap) ? ' · ' + musclesOf(tp.plan.data, exMap) : ''}</span>
            </button>
            <Button block glow icon="play" onClick={() => startPlan(tp.plan.id)} disabled={!tp.plan.data.items.length}>Start training</Button>
          </div>
        ) : (
          <div className="card lg lift col gap-16">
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

        <div className="card lift col gap-16">
          <div className="row between">
            <span className="label-s t-muted">This week</span>
            <span className="row gap-4" style={{ alignItems: 'baseline' }}><span className="data-m">{wkCount}</span><span className="label-s t-muted">of {profile.weekGoal} done</span></span>
          </div>
          <div className="week-dots">
            {DAY_SHORT.map((d, i) => {
              const date = new Date(ws); date.setDate(ws.getDate() + i);
              const cls = done.has(i) ? 'done' : i === today ? 'today' : planned.has(i) && i > today ? 'planned' : '';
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
          <button className="card lift grow col gap-8 tap" style={{ textAlign: 'left' }} onClick={() => { nav.setStatsTab('Overview'); nav.setTab('stats'); }}>
            <span className="label-s t-muted">Streak</span>
            <span className="row gap-4" style={{ alignItems: 'baseline' }}><span className="data-l">{streak}</span><span className="label-s t-muted">week{streak === 1 ? '' : 's'}</span></span>
          </button>
          <button className="card lift grow col gap-8 tap" style={{ textAlign: 'left' }} onClick={() => { nav.setStatsTab('Overview'); nav.setTab('stats'); }}>
            <span className="row gap-4 between" style={{ height: 16, marginRight: -4 }}><span className="label-s t-muted" style={{ whiteSpace: 'nowrap' }}>Volume in t · {now.toLocaleString('en', { month: 'short' })}</span>{volPct !== null && volPct !== 0 && <span className={`tag ${volPct > 0 ? 'mint' : ''}`}>{volPct > 0 ? '+' : '−'}{Math.abs(volPct)}%</span>}</span>
            <span className="data-l">{num(m.volume / 1000, 1)}</span>
          </button>
        </div>
      </div>
      {weightSheet && <EntrySheet onClose={() => setWeightSheet(false)} />}
    </>
  );
}

function QuickAction({ icon, label, onClick }: { icon: 'plus' | 'import' | 'scale'; label: string; onClick: () => void }) {
  return (
    <button className="card lift grow col gap-8 tap" style={{ textAlign: 'left' }} onClick={onClick}>
      <span className="lead" style={{ width: 40, height: 40, background: 'var(--accent-subtle)', color: 'var(--accent)' }}><Icon name={icon} size={20} /></span>
      <span className="body-s-strong">{label}</span>
    </button>
  );
}

export function estMinutes(p: Plan) {
  const sec = p.items.reduce((a, i) => a + Math.max(1, i.sets.length) * (45 + (p.rest ? restFor(p.rest, i.rest) : 60)), 0);
  return Math.max(5, Math.round(sec / 60 / 5) * 5);
}
export function musclesOf(p: { items: { exerciseId: string }[] }, exMap: Map<string, { muscles: string[] }>) {
  const s = new Set<string>(); for (const i of p.items) { const m = exMap.get(i.exerciseId)?.muscles[0]; if (m) s.add(m); }
  return [...s].slice(0, 3).join(', ');
}
