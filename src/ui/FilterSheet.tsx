import { Button, Sheet } from './kit';

export interface FilterGroup { label: string; options: string[]; value: string[]; multi?: boolean; onChange: (v: string[]) => void }

/** Opened from the filter icon in a search field. */
export function FilterSheet({ title = 'Filter', groups, onClear, onClose, result }: { title?: string; groups: FilterGroup[]; onClear: () => void; onClose: () => void; result: string }) {
  return (
    <Sheet onClose={onClose} title={title} tag={<button className="link" onClick={onClear}>Clear</button>}>
      {groups.map((g) => (
        <div key={g.label} className="field"><span>{g.label}</span>
          <div className="row gap-8 wrap">{g.options.map((o) => { const on = g.value.includes(o); return <button key={o} className={`chip ${on ? 'on' : ''}`} aria-pressed={on} onClick={() => g.onChange(g.multi ? (on ? g.value.filter((x) => x !== o) : [...g.value, o]) : [o])}>{o}</button>; })}</div>
        </div>
      ))}
      <Button block glow onClick={onClose}>{result}</Button>
    </Sheet>
  );
}
