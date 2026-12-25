import { useMemo, useState } from 'react';
import { useStore } from '../store';
import { Button, Icon, Sheet } from './kit';
import { BODY_PARTS, type BodyWeight, type Measure } from '../lib/types';
import { fmtDate, uid, ymd } from '../lib/util';

const read = (t: string) => { const v = parseFloat(t.replace(',', '.')); return isNaN(v) ? null : Math.round(v * 10) / 10; };

/** S3: log body weight and measurements for one day. Empty fields are left out. */
export function EntrySheet({ onClose, focus = 'weight' }: { onClose: () => void; focus?: string }) {
  const store = useStore();
  const [date, setDate] = useState(ymd());
  const [val, setVal] = useState<Record<string, string>>({});
  const [more, setMore] = useState(!['weight', 'Chest', 'Waist'].includes(focus));
  const [err, setErr] = useState('');
  const latest = useMemo(() => {
    const m: Record<string, string> = {};
    if (store.weights[0]) m.weight = `${store.weights[0].data.kg} kg`;
    for (const p of BODY_PARTS) { const x = store.measures.find((y) => y.data.part === p); if (x) m[p] = `${x.data.cm} cm`; }
    return m;
  }, [store.weights, store.measures]);
  const parts = more ? BODY_PARTS : BODY_PARTS.slice(0, 2);
  const save = () => {
    const kg = read(val.weight || '');
    if (val.weight && (kg === null || kg < 20 || kg > 400)) return setErr('Body weight should be between 20 and 400 kg.');
    const cms = BODY_PARTS.map((p) => [p, read(val[p] || '')] as const).filter(([p]) => val[p]);
    if (cms.some(([, v]) => v === null || v < 5 || v > 300)) return setErr('Measurements should be between 5 and 300 cm.');
    if (kg === null && !cms.length) return setErr('Fill in at least one value.');
    if (kg !== null) store.save<BodyWeight>('bodyweight', store.weights.find((w) => w.data.date === date)?.id || uid('bw-'), { date, kg });
    for (const [part, cm] of cms) store.save<Measure>('measure', store.measures.find((m) => m.data.date === date && m.data.part === part)?.id || uid('m-'), { date, part, cm: cm! });
    store.toast('Entry saved'); onClose();
  };
  const field = (key: string, label: string, unit: string) => (
    <label className="field" key={key}><span>{label}</span>
      <input className="input" inputMode="decimal" autoFocus={focus === key} placeholder={latest[key] || unit} value={val[key] || ''} onChange={(e) => { setVal({ ...val, [key]: e.target.value.replace(/[^0-9.,]/g, '') }); setErr(''); }} onKeyDown={(e) => { if (e.key === 'Enter') save(); }} />
    </label>
  );
  return (
    <Sheet onClose={onClose} title="New entry" tag={
      <label className="tag" style={{ overflow: 'hidden' }}>{date === ymd() ? 'Today, ' + fmtDate(date + 'T12:00:00').split(', ')[1] : fmtDate(date + 'T12:00:00')}
        <input type="date" aria-label="Date" value={date} max={ymd()} onChange={(e) => e.target.value && setDate(e.target.value)} style={{ position: 'absolute', inset: 0, opacity: 0, width: '100%', height: '100%' }} />
      </label>}>
      {err && <div className="error-box" role="alert">{err}</div>}
      {field('weight', 'Body weight', 'kg')}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px 10px' }}>{parts.map((p) => field(p, p, 'cm'))}</div>
      {!more && <button className="link" style={{ alignSelf: 'flex-start' }} onClick={() => setMore(true)}><Icon name="plus" size={14} />More measurements</button>}
      <div className="hint"><Icon name="info" size={18} /><span>Body weight is also used for body-weight exercises like pull-ups.</span></div>
      <Button block glow onClick={save}>Save entry</Button>
    </Sheet>
  );
}
