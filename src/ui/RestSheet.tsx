import { useRef, useState } from 'react';
import { Button, Icon, Seg, Sheet, useHold } from './kit';
import { REST_MAX, REST_MIN, fmtRest, restClock, restFor } from '../lib/util';

const PRESETS = [60, 90, 120, 180, 300];

type Props = {
  onClose: () => void;
  /** The training's rest time in seconds. 0 = the timer is switched off for the whole training. */
  base: number;
  /** Used when the training's timer is off and has to be switched on again. */
  fallback: number;
} & (
  | { mode: 'training'; onSave: (rest: number) => void }
  | { mode: 'exercise'; name: string; own?: number; /** ask whether the change also applies to the saved training */ askScope?: boolean; onSave: (own: number | undefined, scope: 'session' | 'always') => void }
);

/** Rest time for the whole training, or an individual rest time for one exercise. */
export function RestSheet(p: Props) {
  const ex = p.mode === 'exercise';
  const off = p.base === 0;
  const def = p.base || p.fallback;
  const [own, setOwn] = useState(ex && p.own !== undefined);
  const [sec, setSec] = useState(ex && p.own !== undefined ? p.own : def);
  const [scope, setScope] = useState<'session' | 'always'>('always');
  const shown = ex && !own ? def : sec;
  const live = useRef(shown); live.current = shown;
  const set = (v: number) => { live.current = v; setSec(v); if (ex) setOwn(true); };
  const min = ex ? 0 : REST_MIN;
  const minus = useHold(() => set(live.current <= REST_MIN ? min : Math.max(min, live.current - 15)));
  const plus = useHold(() => set(Math.min(REST_MAX, live.current + 15)));
  const save = () => { if (p.mode === 'exercise') p.onSave(own ? sec : undefined, scope); else p.onSave(sec); p.onClose(); };

  return (
    <Sheet onClose={p.onClose} title="Rest time" tag={<span className="tag" style={{ flexShrink: 1, minWidth: 0 }}><span className="ellipsis">{p.mode === 'exercise' ? p.name : 'All exercises'}</span></span>}>
      <div className="body-m t-secondary">{ex ? 'Counts down after each set of this exercise. The other exercises don’t change.' : 'Counts down after each set. Exercises with their own time keep it.'}</div>
      {ex && <Seg raised label="Which rest time" value={own ? 'own' : 'base'} onChange={(v) => { if (v === 'own') { setOwn(true); setSec(shown || def); } else setOwn(false); }} options={[{ id: 'base', label: `Same as training · ${fmtRest(def)}` }, { id: 'own', label: 'Own time' }]} />}
      <div className={`stepper rest ${ex && !own ? 'muted' : ''}`}>
        <button className="sbtn minus" aria-label="15 seconds less" {...minus}><Icon name="minus" /></button>
        <div className="sval"><span className="label-s t-muted">Rest after each set</span><output aria-live="polite">{shown ? restClock(shown) : 'Off'}</output></div>
        <button className="sbtn plus" aria-label="15 seconds more" {...plus}><Icon name="plus" /></button>
      </div>
      <div className="row gap-8" style={{ justifyContent: 'space-between' }}>
        {[...PRESETS, ...(ex ? [0] : [])].map((v) => <button key={v} className={`chip ${v ? 'mono' : ''} ${shown === v && (!ex || own) ? 'on' : ''}`} style={{ padding: 0, flex: '1 1 0', textAlign: 'center' }} onClick={() => set(v)}>{v ? restClock(v) : 'Off'}</button>)}
      </div>
      {p.mode === 'exercise' && p.askScope && (
        <div className="field"><span>Apply to</span>
          <Seg raised label="Apply to" value={scope} onChange={setScope} options={[{ id: 'session', label: 'This session only' }, { id: 'always', label: 'All future sessions' }]} />
        </div>
      )}
      {off && <div className="hint"><Icon name="info" size={18} /><span>The timer is off for this training. Saving turns it on.</span></div>}
      <Button block glow onClick={save}>Save rest time</Button>
    </Sheet>
  );
}

/** Small timer mark in list rows, shown only when an exercise has its own rest time. */
export function OwnRest({ base, own }: { base: number; own?: number }) {
  if (own === undefined || base === 0) return null;
  const r = restFor(base, own);
  return <> · <span className="own-rest"><Icon name="timer" size={13} />{r ? fmtRest(r) : 'no rest'}</span></>;
}
