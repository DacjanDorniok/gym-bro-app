import { useMemo, useState } from 'react';
import { useStore } from '../store';
import { Button, Icon, Lead, Row, SearchField, Sheet } from './kit';
import { GroupChips, matches } from '../screens/Exercises';

/** Bottom sheet to pick one or more exercises from the library. */
export function ExercisePicker({ onClose, onPick, multi = true, title = 'Add exercises', exclude = [] }: { onClose: () => void; onPick: (ids: string[]) => void; multi?: boolean; title?: string; exclude?: string[] }) {
  const { exercises } = useStore();
  const [q, setQ] = useState('');
  const [muscle, setMuscle] = useState('All');
  const [sel, setSel] = useState<string[]>([]);
  const list = useMemo(() => exercises.filter((e) => !exclude.includes(e.id) && matches(e, q, muscle)), [exercises, q, muscle, exclude]);
  const toggle = (id: string) => {
    if (!multi) { onPick([id]); onClose(); return; }
    setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  };
  return (
    <Sheet onClose={onClose} title={title}>
      <SearchField raised placeholder={`Search ${exercises.length} exercises`} value={q} onChange={setQ} />
      <GroupChips value={muscle} onChange={setMuscle} />
      <div className="list" style={{ minHeight: 280 }}>
        {list.map((e) => {
          const on = sel.includes(e.id);
          return <Row key={e.id} className="raised" lead={<Lead icon="dumbbell" tone="exercise" photo={e.data.photo} />} title={e.data.name} sub={`${e.data.muscles[0]} · ${e.data.equipment}`} onClick={() => toggle(e.id)}
            right={multi && <span className="set-dot" style={{ background: on ? 'var(--accent)' : 'var(--bg-surface)', color: 'var(--text-on-accent)' }}>{on && <Icon name="check" size={14} />}</span>} />;
        })}
        {!list.length && <div className="body-s t-muted" style={{ textAlign: 'center', padding: 24 }}>No exercises match. You can create a new one in Exercises.</div>}
      </div>
      {multi && <div className="sheet-foot"><Button block glow disabled={!sel.length} onClick={() => { onPick(sel); onClose(); }}>{sel.length ? `Add ${sel.length} exercise${sel.length > 1 ? 's' : ''}` : 'Select exercises'}</Button></div>}
    </Sheet>
  );
}
