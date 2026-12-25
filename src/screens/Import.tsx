import { useMemo, useState } from 'react';
import { useStore } from '../store';
import { useNav } from '../nav';
import { Button, Icon, Lead, NavHeader, Section } from '../ui/kit';
import type { Exercise, Plan } from '../lib/types';
import { REST_MAX, fmtRest, nowIso, uid } from '../lib/util';

const EXAMPLE = `Push Day B
Bench press 4x8 @ 80 kg, rest 3 min
Incline DB press 3x10 24
Cable fly 3x12
Triceps pushdown 3x12 @ 25`;

interface Line { raw: string; name: string; sets: number; reps: number; w: number; rest?: number; matchId?: string }

function parse(text: string, exercises: { id: string; data: Exercise }[]) {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  let title = '';
  const out: Line[] = [];
  const re = /^[-•*\d.)\s]*(.+?)[\s:,-]+(\d+)\s*[x×*]\s*(\d+)(?:\s*(?:@|,|at)?\s*(\d+(?:[.,]\d+)?)\s*(?:kg)?)?\s*$/i;
  // optional own rest time at the end of a line: "rest 90 s", "rest 3 min", "rest 2:30"
  const restRe = /[\s,;·(]*\brest\s*:?\s*(\d+)(?::(\d{2}))?\s*(s|sec|m|min)?\w*\)?\s*$/i;
  lines.forEach((raw, i) => {
    const rm = raw.match(restRe); const l = raw.replace(restRe, '').trim() || raw;
    const rest = rm ? Math.min(REST_MAX, rm[2] ? +rm[1] * 60 + +rm[2] : /^m/i.test(rm[3] || '') || (!rm[3] && +rm[1] < 10) ? +rm[1] * 60 : +rm[1]) : undefined;
    const m = l.match(re);
    if (!m && i === 0) { title = l; return; }
    const name = (m ? m[1] : l.replace(/^[-•*\d.)\s]+/, '')).trim();
    const n = name.toLowerCase();
    const hit = exercises.find((e) => e.data.name.toLowerCase() === n) || exercises.find((e) => e.data.name.toLowerCase().includes(n) || n.includes(e.data.name.toLowerCase()));
    out.push({ raw, name, rest, sets: m ? +m[2] : hit?.data.defaultSets.length || 3, reps: m ? +m[3] : hit?.data.defaultSets[0]?.r || 10, w: m && m[4] ? parseFloat(m[4].replace(',', '.')) : hit?.data.defaultSets[0]?.w || 0, matchId: hit?.id });
  });
  return { title, lines: out };
}

export function ImportScreen() {
  const store = useStore();
  const nav = useNav();
  const [text, setText] = useState('');
  const { title, lines } = useMemo(() => parse(text, store.exercises), [text, store.exercises]);
  const create = () => {
    const items: Plan['items'] = [];
    for (const l of lines) {
      let id = l.matchId;
      if (!id) {
        id = uid('ex-');
        store.save('exercise', id, { name: l.name[0].toUpperCase() + l.name.slice(1), muscles: ['Full body'], equipment: 'Other', type: l.w ? 'weight' : 'bodyweight', timed: false, defaultSets: Array.from({ length: l.sets }, () => ({ w: l.w, r: l.reps })), custom: true, createdAt: nowIso() } satisfies Exercise);
      }
      items.push({ exerciseId: id, sets: Array.from({ length: l.sets }, () => ({ w: l.w, r: l.reps })), ...(l.rest !== undefined ? { rest: l.rest } : {}) });
    }
    const pid = uid('p-');
    store.save('plan', pid, { name: title || 'Imported training', description: '', days: [], rest: store.profile.restDefault || 90, items, createdAt: nowIso() } satisfies Plan);
    store.toast('Training imported');
    nav.replace({ name: 'plan', id: pid });
  };
  return (
    <>
      <div className="band training" />
      <div className="statusbar-space" />
      <NavHeader title="Import a training" onBack={nav.pop} backIcon="x" />
      <div className="content with-footer">
        <div className="body-m t-secondary">Paste a training from notes, a message or a coach’s plan. Use one exercise per line, like <span className="t-primary">Bench press 4x8 @ 80</span>. Add <span className="t-primary">rest 3 min</span> if an exercise needs its own rest time. The first line can be the name.</div>
        <textarea className="input" style={{ minHeight: 176, fontFamily: 'var(--f-mono)', fontSize: 14, lineHeight: '22px' }} placeholder={EXAMPLE} value={text} onChange={(e) => setText(e.target.value)} />
        {!text && <Button size="s" variant="outline" onClick={() => setText(EXAMPLE)}>Use an example</Button>}
        {lines.length > 0 && (
          <>
            <Section title={title || 'Imported training'} right={<span className="label-s t-accent">{lines.length}</span>} />
            <div className="list">
              {lines.map((l, i) => (
                <div key={i} className="list-row num">
                  <Lead tone="exercise" s36>{String(i + 1).padStart(2, '0')}</Lead>
                  <span className="row-text"><span className="body-m-strong ellipsis">{l.matchId ? store.exMap.get(l.matchId)?.name : l.name}</span><span className="row-sub ellipsis">{l.sets} × {l.reps}{l.w ? ` · ${l.w} kg` : ''}{l.rest !== undefined && <> · <span className="own-rest"><Icon name="timer" size={13} />{l.rest ? fmtRest(l.rest) : 'no rest'}</span></>}</span></span>
                  {l.matchId ? <Icon name="check" size={18} style={{ color: 'var(--accent)' }} /> : <span className="tag volt">New</span>}
                </div>
              ))}
            </div>
            {lines.some((l) => !l.matchId) && <div className="body-s t-muted">Exercises marked “New” will be added to your library. You can set their muscle groups later.</div>}
          </>
        )}
      </div>
      <div className="footer"><Button block glow disabled={!lines.length} onClick={create}>Create training</Button></div>
    </>
  );
}
