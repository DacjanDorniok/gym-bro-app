import { useMemo, useState } from 'react';
import { useStore } from '../store';
import { Button, Icon, Sheet } from './kit';
import { MUSCLES } from '../lib/types';

/** Bottom sheet to pick one or more exercises from the library. */
export function ExercisePicker({ onClose, onPick, multi = true, title = 'Add exercises', exclude = [] }: { onClose: () => void; onPick: (ids: string[]) => void; multi?: boolean; title?: string; exclude?: string[] }) {
  const { exercises } = useStore();
  const [q, setQ] = useState('');
  const [muscle, setMuscle] = useState('All');
  const [sel, setSel] = useState<string[]>([]);
  const list = useMemo(() => exercises.filter((e) => !exclude.includes(e.id) && (muscle === 'All' || e.data.muscles.includes(muscle)) && e.data.name.toLowerCase().includes(q.trim().toLowerCase())), [exercises, q, muscle, exclude]);
  const toggle = (id: string) => {
    if (!multi) { onPick([id]); onClose(); return; }
    setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  };
  return (
    <Sheet onClose={onClose} title={title}>
      <label className="search"><Icon name="search" size={20} /><input placeholder={`Search ${exercises.length} exercises`} value={q} onChange={(e) => setQ(e.target.value)} /></label>
      <div className="chips">
        {['All', ...MUSCLES].map((m) => <button key={m} className={`chip ${muscle === m ? 'on' : ''}`} onClick={() => setMuscle(m)}>{m}</button>)}
      </div>
      <div className="list" style={{ minHeight: 200 }}>
        {list.map((e) => {
          const on = sel.includes(e.id);
          return (
            <button key={e.id} className="list-row tap" onClick={() => toggle(e.id)} style={{ background: on ? 'var(--accent-subtle)' : 'var(--bg-raised)', minHeight: 56 }}>
              <span className="lead exercise" style={{ width: 36, height: 36 }}><Icon name="dumbbell" size={18} /></span>
              <span className="grow col" style={{ minWidth: 0 }}>
                <span className="body-m-strong ellipsis">{e.data.name}</span>
                <span className="body-s t-muted ellipsis">{e.data.muscles.join(', ')} · {e.data.equipment}</span>
              </span>
              {multi && <span className="set-dot" style={{ background: on ? 'var(--accent)' : 'var(--bg-surface)', color: 'var(--text-on-accent)' }}>{on && <Icon name="check" size={16} />}</span>}
            </button>
          );
        })}
        {!list.length && <div className="body-s t-muted" style={{ textAlign: 'center', padding: 24 }}>No exercises match. You can create new ones in the Exercises tab.</div>}
      </div>
      {multi && (
        <div style={{ position: 'sticky', bottom: 0, paddingTop: 8, background: 'var(--bg-surface)' }}>
          <Button block glow disabled={!sel.length} onClick={() => { onPick(sel); onClose(); }}>{sel.length ? `Add ${sel.length} exercise${sel.length > 1 ? 's' : ''}` : 'Select exercises'}</Button>
        </div>
      )}
    </Sheet>
  );
}
