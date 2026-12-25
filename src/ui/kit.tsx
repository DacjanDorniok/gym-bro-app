import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ICONS, type IconName } from './icons';
import { DAY_SHORT, type Exercise } from '../lib/types';
import { num, vibrate } from '../lib/util';

export function Icon({ name, size = 24, style, className }: { name: IconName; size?: number; style?: CSSProperties; className?: string }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={style} className={className} aria-hidden dangerouslySetInnerHTML={{ __html: ICONS[name] }} />;
}

type Size = 'l' | 's';
/** Button outline from the Figma component: rounded top-left and bottom-right, 45° cut top-right and bottom-left. */
function BtnShape({ size, outline }: { size: Size; outline: boolean }) {
  const ref = useRef<SVGSVGElement>(null);
  const [w, setW] = useState(0);
  useLayoutEffect(() => {
    const btn = ref.current?.parentElement; if (!btn) return;
    const measure = () => setW(btn.offsetWidth);
    measure();
    const ro = new ResizeObserver(measure); ro.observe(btn);
    return () => ro.disconnect();
  }, []);
  const h = size === 'l' ? 52 : 40, c = size === 'l' ? 12 : 10, tl = size === 'l' ? 9 : 7, br = size === 'l' ? 9 : 7;
  const o = outline ? 0.5 : 0; const x = w - o, y = h - o;
  const d = w ? `M${tl} ${o}H${w - c}L${x} ${c}V${h - br}A${br - o} ${br - o} 0 0 1 ${w - br} ${y}H${c}L${o} ${h - c}V${tl}A${tl - o} ${tl - o} 0 0 1 ${tl} ${o}Z` : '';
  return <svg ref={ref} className="shape" aria-hidden><path d={d} /></svg>;
}

type BtnProps = { children?: ReactNode; icon?: IconName; onClick?: () => void; variant?: 'primary' | 'secondary' | 'outline' | 'text' | 'danger'; size?: Size; block?: boolean; disabled?: boolean; glow?: boolean; type?: 'button' | 'submit'; className?: string; busy?: boolean; label?: string };
export function Button({ children, icon, onClick, variant = 'primary', size = 'l', block, disabled, glow, type = 'button', className = '', busy, label }: BtnProps) {
  return (
    <button type={type} aria-label={label} className={`btn ${variant} ${size === 's' ? 's' : ''} ${block ? 'block' : ''} ${glow && !disabled ? 'glow' : ''} ${className}`} onClick={() => { vibrate(10); onClick?.(); }} disabled={disabled || busy}>
      {variant !== 'text' && <BtnShape size={size} outline={variant === 'secondary' || variant === 'outline'} />}
      {busy ? <span className="spinner" /> : icon && <Icon name={icon} size={size === 's' ? 16 : 18} style={variant === 'primary' && icon === 'play' ? { color: 'var(--text-primary)' } : undefined} />}
      {children && <span>{children}</span>}
    </button>
  );
}

export function IconBtn({ name, onClick, accent, size, lg, sm, label, style }: { name: IconName; onClick?: () => void; accent?: boolean; size?: number; lg?: boolean; sm?: boolean; label: string; style?: CSSProperties }) {
  return (
    <button className={`icon-btn ${accent ? 'accent' : ''} ${lg ? 'lg' : ''} ${sm ? 'sm' : ''}`} onClick={() => { vibrate(10); onClick?.(); }} aria-label={label} style={style}>
      <Icon name={name} size={size ?? (sm ? 16 : 20)} />
    </button>
  );
}

export type Ctx = 'home' | 'training' | 'exercise' | 'stats';
export const CTX_ICON: Record<Ctx, IconName> = { home: 'home', training: 'clipboard', exercise: 'dumbbell', stats: 'chart' };

export function Emblem({ ctx, icon, size = 40, photo }: { ctx: Ctx; icon?: IconName; size?: number; photo?: string }) {
  return (
    <div className="emblem" style={{ width: size, height: size, background: `var(--ctx-${ctx}-subtle)`, color: `var(--ctx-${ctx})` }}>
      {photo ? <img src={photo} alt="" /> : <Icon name={icon || CTX_ICON[ctx]} size={size > 54 ? 26 : size > 40 ? 24 : 20} />}
    </div>
  );
}

export function ContextPill({ ctx, label, icon }: { ctx: Ctx; label: string; icon?: IconName }) {
  return (
    <span className="pill" style={{ background: `var(--ctx-${ctx}-subtle)`, color: `var(--ctx-${ctx})` }}>
      <Icon name={icon || CTX_ICON[ctx]} size={12} /> {label}
    </span>
  );
}

export function NavHeader({ title, pill, onBack, right, backIcon = 'chevron-left' }: { title: ReactNode; pill?: ReactNode; onBack?: () => void; right?: ReactNode; backIcon?: IconName }) {
  return (
    <div className="hdr">
      {onBack ? <IconBtn name={backIcon} onClick={onBack} label={backIcon === 'x' ? 'Close' : 'Back'} /> : <div style={{ width: 40 }} />}
      <div className="hdr-mid">
        {pill}
        <div className="h3 ellipsis" style={{ maxWidth: '100%' }}>{title}</div>
      </div>
      {right ?? <div style={{ width: 40 }} />}
    </div>
  );
}

export function LargeHeader({ ctx, title, right, tight }: { ctx: Ctx; title: string; right?: ReactNode; tight?: boolean }) {
  return (
    <div className={`hdr-large ${tight ? 'tight' : ''}`}>
      <Emblem ctx={ctx} />
      <div className="h1 grow ellipsis">{title}</div>
      {right}
    </div>
  );
}

/** Round icon at the start of a list row. */
export function Lead({ icon, tone = '', children, photo, s36 }: { icon?: IconName; tone?: '' | 'training' | 'exercise' | 'stats'; children?: ReactNode; photo?: string; s36?: boolean }) {
  return <span className={`lead ${tone} ${children ? 'num' : ''} ${s36 ? 's36' : ''}`}>{photo ? <img src={photo} alt="" /> : children ?? (icon && <Icon name={icon} size={s36 ? 18 : 20} />)}</span>;
}

/** Standard list row: icon, title, one line below, optional value and chevron. */
export function Row({ lead, title, sub, right, chevron, onClick, className = '', label }: { lead?: ReactNode; title: ReactNode; sub?: ReactNode; right?: ReactNode; chevron?: boolean; onClick?: () => void; className?: string; label?: string }) {
  const body = (
    <>
      {lead}
      <span className="row-text"><span className="body-m-strong ellipsis">{title}</span>{sub !== undefined && <span className="row-sub ellipsis">{sub}</span>}</span>
      {right}
      {chevron && <Icon name="chevron-right" size={18} className="chev" />}
    </>
  );
  return onClick ? <button className={`list-row tap ${className}`} onClick={onClick} aria-label={label}>{body}</button> : <div className={`list-row ${className}`}>{body}</div>;
}

export function Section({ title, right }: { title: ReactNode; right?: ReactNode }) {
  return <div className="sec-row"><h2 className="h3" style={{ margin: 0 }}>{title}</h2>{right}</div>;
}

export function Seg<T extends string>({ options, value, onChange, raised, label }: { options: { id: T; label: string }[]; value: T | undefined; onChange: (v: T) => void; raised?: boolean; label?: string }) {
  return <div className={`seg ${raised ? 'raised' : ''}`} role="group" aria-label={label}>{options.map((o) => <button key={o.id} className={value === o.id ? 'on' : ''} aria-pressed={value === o.id} onClick={() => { vibrate(8); onChange(o.id); }}>{o.label}</button>)}</div>;
}

export function DayPick({ days, onChange }: { days: number[]; onChange: (d: number[]) => void }) {
  const names = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  return <div className="daypick">{DAY_SHORT.map((d, i) => { const on = days.includes(i); return <button key={i} className={on ? 'on' : ''} aria-label={names[i]} aria-pressed={on} onClick={() => { vibrate(8); onChange(on ? days.filter((x) => x !== i) : [...days, i].sort()); }}>{d}</button>; })}</div>;
}

export function SearchField({ placeholder, value, onChange, onFilter, filtered, raised }: { placeholder: string; value: string; onChange: (v: string) => void; onFilter?: () => void; filtered?: boolean; raised?: boolean }) {
  return (
    <div className={`search ${raised ? 'raised' : ''}`}>
      <Icon name="search" size={20} />
      <input placeholder={placeholder} aria-label={placeholder} value={value} onChange={(e) => onChange(e.target.value)} enterKeyHint="search" autoCorrect="off" />
      {value ? <button className="clear hit" aria-label="Clear search" onClick={() => onChange('')}><Icon name="x" size={12} /></button>
        : onFilter && <button className="hit" aria-label="Filter" onClick={onFilter} style={filtered ? { color: 'var(--accent)' } : undefined}><Icon name="filter" size={20} />{filtered && <span className="dot" />}</button>}
    </div>
  );
}

export function Stat({ label, value, unit, tag, grow = 1, tagTone = 'mint' }: { label: string; value: string; unit?: string; tag?: string; grow?: number; tagTone?: '' | 'mint' | 'danger' }) {
  return (
    <div className="stat" style={{ flex: `${grow} 1 0` }}>
      <span className="label-s t-muted ellipsis" style={{ maxWidth: '100%' }}>{label}</span>
      <span className="val"><span className="data-l">{value}</span>{unit && <span className="label-s t-muted">{unit}</span>}</span>
      {tag && <span className={`tag ${tagTone}`}>{tag}</span>}
    </div>
  );
}

export function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return <button className={`toggle ${on ? 'on' : ''}`} role="switch" aria-checked={on} aria-label={label} onClick={() => { vibrate(10); onChange(!on); }} />;
}

export function Sheet({ onClose, children, title, tag }: { onClose: () => void; children: ReactNode; title?: ReactNode; tag?: ReactNode }) {
  return createPortal(
    <div className="scrim" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <div className="grab" />
        <div className="sheet-body">
          {title && <div className="row between gap-12"><div className="h2 ellipsis">{title}</div>{tag}</div>}
          {children}
        </div>
      </div>
    </div>,
    document.body,
  );
}

export function Dialog({ onClose, children }: { onClose?: () => void; children: ReactNode }) {
  return createPortal(
    <div className="scrim center" onClick={onClose}>
      <div className="dialog" onClick={(e) => e.stopPropagation()}>{children}</div>
    </div>,
    document.body,
  );
}

export function Confirm({ title, text, confirm = 'Delete', danger = true, onConfirm, onClose }: { title: string; text?: string; confirm?: string; danger?: boolean; onConfirm: () => void; onClose: () => void }) {
  return (
    <Dialog onClose={onClose}>
      <div className="h2">{title}</div>
      {text && <div className="body-m t-secondary">{text}</div>}
      <Button variant={danger ? 'danger' : 'primary'} block onClick={() => { onConfirm(); onClose(); }}>{confirm}</Button>
      <Button variant="secondary" block onClick={onClose}>Cancel</Button>
    </Dialog>
  );
}

export function ActionSheet({ onClose, actions, title }: { onClose: () => void; title?: string; actions: { label: string; sub?: string; icon: IconName; danger?: boolean; onClick: () => void }[] }) {
  return (
    <Sheet onClose={onClose} title={title}>
      <div className="list">
        {actions.map((a) => (
          <Row key={a.label} className="raised" lead={<span className="lead" style={a.danger ? { background: 'var(--danger-subtle)', color: 'var(--danger)' } : undefined}><Icon name={a.icon} size={20} /></span>}
            title={<span style={a.danger ? { color: 'var(--danger)' } : undefined}>{a.label}</span>} sub={a.sub} onClick={() => { onClose(); a.onClick(); }} />
        ))}
      </div>
    </Sheet>
  );
}

/** A tap makes one step; press and hold repeats it, faster after a moment. A swipe that starts on the button changes nothing. */
export function useHold(step: () => void) {
  const t = useRef<number | undefined>(undefined);
  const held = useRef(0); const down = useRef(false);
  const fn = useRef(step); fn.current = step;
  const stop = () => { window.clearTimeout(t.current); down.current = false; };
  useEffect(() => () => window.clearTimeout(t.current), []);
  return {
    onPointerDown: () => {
      down.current = true; held.current = 0;
      t.current = window.setTimeout(function tick() { held.current++; vibrate(4); fn.current(); t.current = window.setTimeout(tick, held.current > 6 ? 60 : 120); }, 450);
    },
    onPointerUp: () => { if (down.current && !held.current) { vibrate(8); fn.current(); } stop(); },
    onPointerLeave: stop, onPointerCancel: stop,
    onContextMenu: (e: { preventDefault: () => void }) => e.preventDefault(),
    onClick: (e: { detail: number }) => { if (e.detail === 0) fn.current(); }, // keyboard and screen readers
  };
}

/** A5-style big stepper. */
export function BigStepper({ kind, label, value, step, onChange, decimals = 2 }: { kind: 'weight' | 'reps'; label: string; value: number; step: number; onChange: (v: number) => void; decimals?: number }) {
  const [text, setText] = useState(String(value));
  const focused = useRef(false); const live = useRef(value);
  useEffect(() => { live.current = value; if (!focused.current) setText(String(value)); }, [value]);
  const set = (v: number) => { const r = Math.max(0, Math.round(v * 10 ** decimals) / 10 ** decimals); live.current = r; onChange(r); setText(String(r)); };
  const minus = useHold(() => set(live.current - step)); const plus = useHold(() => set(live.current + step));
  return (
    <div className={`stepper ${kind}`}>
      <button className="sbtn minus" aria-label={`Decrease ${label}`} {...minus}><Icon name="minus" /></button>
      <div className="sval">
        <span className="label-s t-muted">{label}</span>
        <input inputMode={decimals ? 'decimal' : 'numeric'} value={text} aria-label={label}
          onFocus={(e) => { focused.current = true; e.target.select(); }}
          onBlur={() => { focused.current = false; const v = parseFloat(text.replace(',', '.')); set(isNaN(v) ? value : v); }}
          onChange={(e) => setText(e.target.value.replace(/[^0-9.,]/g, ''))}
          onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
      </div>
      <button className="sbtn plus" aria-label={`Increase ${label}`} {...plus}><Icon name="plus" /></button>
    </div>
  );
}

export function NumInput({ value, onChange, decimals = 2, label, width, max = 9999 }: { value: number; onChange: (v: number) => void; decimals?: number; label: string; width?: string | number; max?: number }) {
  const [text, setText] = useState(String(value));
  const focused = useRef(false);
  useEffect(() => { if (!focused.current) setText(String(value)); }, [value]);
  const read = (t: string) => { const v = parseFloat(t.replace(',', '.')); return isNaN(v) ? null : Math.min(max, Math.max(0, Math.round(v * 10 ** decimals) / 10 ** decimals)); };
  return <input inputMode={decimals ? 'decimal' : 'numeric'} aria-label={label} value={text} style={{ width }}
    onFocus={(e) => { focused.current = true; e.target.select(); }}
    onChange={(e) => { const t = e.target.value.replace(/[^0-9.,]/g, ''); setText(t); const v = read(t); if (v !== null) onChange(v); }}
    onBlur={() => { focused.current = false; setText(String(value)); }}
    onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />;
}

export function MiniStepper({ value, step, onChange, label, decimals = 2, min = 0 }: { value: number; step: number; onChange: (v: number) => void; label: string; decimals?: number; min?: number }) {
  const set = (v: number) => onChange(Math.max(min, Math.round(v * 10 ** decimals) / 10 ** decimals));
  return (
    <div className="mini-stepper">
      <button aria-label={`Decrease ${label}`} onClick={() => { vibrate(8); set(value - step); }}><Icon name="minus" size={16} /></button>
      <NumInput value={value} decimals={decimals} label={label} width={`${Math.max(1, String(value).length)}ch`} onChange={(v) => set(v)} />
      <button aria-label={`Increase ${label}`} onClick={() => { vibrate(8); set(value + step); }}><Icon name="plus" size={16} /></button>
    </div>
  );
}

/** "Sets" with a stepper, then one editable row per set (E4). Used for new exercises and for exercises in a training. */
export function SetsEditor({ sets, onChange, ex, raised, title = 'Sets' }: { sets: { w: number; r: number }[]; onChange: (s: { w: number; r: number }[]) => void; ex?: Pick<Exercise, 'type' | 'timed'>; raised?: boolean; title?: string }) {
  const count = (n: number) => { n = Math.min(20, Math.max(1, n)); onChange(n <= sets.length ? sets.slice(0, n) : [...sets, ...Array.from({ length: n - sets.length }, () => ({ ...(sets[sets.length - 1] || { w: 0, r: 10 }) }))]); };
  const at = (i: number, p: Partial<{ w: number; r: number }>) => onChange(sets.map((s, j) => (j === i ? { ...s, ...p } : s)));
  return (
    <>
      <div className="row between"><span className="h3">{title}</span><MiniStepper value={sets.length} step={1} min={1} decimals={0} label="number of sets" onChange={count} /></div>
      {sets.map((s, i) => (
        <div key={i} className={`row gap-8 ${raised ? 'raised-fields' : ''}`}>
          <span className="label-s t-secondary" style={{ width: 52, flex: 'none' }}>Set {i + 1}</span>
          <label className="num-field"><NumInput value={s.r} decimals={0} label={`Set ${i + 1} ${ex?.timed ? 'seconds' : 'reps'}`} onChange={(r) => at(i, { r })} /><span>{ex?.timed ? 'sec' : 'reps'}</span></label>
          <label className="num-field"><NumInput value={s.w} label={`Set ${i + 1} ${ex?.type === 'bodyweight' ? 'extra weight' : 'weight'}`} onChange={(w) => at(i, { w })} /><span>{ex?.type === 'bodyweight' ? '+ kg' : 'kg'}</span></label>
        </div>
      ))}
    </>
  );
}

export function Empty({ ctx, icon, title, text, action }: { ctx: Ctx; icon?: IconName; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="empty">
      <span className="lead" style={{ width: 48, height: 48 }}><Icon name={icon || CTX_ICON[ctx]} size={22} /></span>
      <div className="body-m-strong">{title}</div>
      {text && <div className="body-s t-muted" style={{ maxWidth: 280 }}>{text}</div>}
      {action}
    </div>
  );
}

export function useNow(ms = 1000) {
  const [, set] = useState(0);
  useEffect(() => { const i = window.setInterval(() => set((x) => x + 1), ms); return () => window.clearInterval(i); }, [ms]);
  return Date.now();
}

// ---------- Charts (hand-drawn SVG, no library) ----------
function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null); const [w, setW] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return;
    setW(el.offsetWidth);
    const ro = new ResizeObserver(() => setW(el.offsetWidth)); ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

/** Line chart from the prototype. Touch or drag along it to read a single value. */
export function LineChart({ points, height = 100, unit = '', label = 'Progress' }: { points: { x: number; y: number; label?: string }[]; height?: number; unit?: string; label?: string }) {
  const [ref, W] = useWidth<HTMLDivElement>();
  const [at, setAt] = useState<number | null>(null);
  if (points.length < 2) return <div className="body-s t-muted" style={{ height, display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>Log this a couple of times to see your progress line.</div>;
  const xs = points.map((p) => p.x), ys = points.map((p) => p.y);
  const x0 = Math.min(...xs), x1 = Math.max(...xs); let y0 = Math.min(...ys), y1 = Math.max(...ys);
  if (y0 === y1) { y0 -= 1; y1 += 1; }
  const X = (x: number) => 6 + ((x - x0) / (x1 - x0 || 1)) * (W - 12);
  const Y = (y: number) => 16 + (1 - (y - y0) / (y1 - y0)) * (height - 26);
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${X(p.x).toFixed(1)} ${Y(p.y).toFixed(1)}`).join('');
  const last = points[points.length - 1]; const cur = at === null ? last : points[at];
  const read = (e: { clientX: number }) => {
    const r = ref.current!.getBoundingClientRect(); const px = e.clientX - r.left;
    let b = 0; points.forEach((p, i) => { if (Math.abs(X(p.x) - px) < Math.abs(X(points[b].x) - px)) b = i; }); setAt(b);
  };
  return (
    <div ref={ref} className="chart" style={{ height }} role="img" aria-label={`${label}: from ${num(points[0].y, 2)}${unit} to ${num(last.y, 2)}${unit}`}
      onPointerDown={read} onPointerMove={(e) => { if (at !== null || e.pointerType === 'mouse') read(e); }} onPointerUp={(e) => { if (e.pointerType !== 'mouse') window.setTimeout(() => setAt(null), 1600); }} onPointerCancel={() => setAt(null)} onPointerLeave={(e) => { if (e.pointerType === 'mouse') setAt(null); }}>
      {W > 0 && (
        <svg width={W} height={height} aria-hidden style={{ display: 'block' }}>
          {[0.25, 0.5, 0.75].map((f) => <line key={f} x1={0} x2={W} y1={f * height} y2={f * height} stroke="var(--bg-raised)" />)}
          <path d={`${d}L${X(last.x)} ${height}L${X(points[0].x)} ${height}Z`} fill="var(--accent)" fillOpacity=".12" />
          <path d={d} fill="none" stroke="var(--accent)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
          <circle cx={X(cur.x)} cy={Y(cur.y)} r="5" fill="var(--bg-surface)" stroke="var(--accent)" strokeWidth="2.5" />
        </svg>
      )}
      {at !== null && <div className="tip" style={{ left: Math.min(W - 56, Math.max(56, X(cur.x))), top: Math.max(-12, Y(cur.y) - 36) }}>{num(cur.y, 2)}{unit} {cur.label && <span>{cur.label}</span>}</div>}
    </div>
  );
}

export function BarChart({ bars, goal = 0 }: { bars: { label: string; value: number; hi?: boolean }[]; goal?: number }) {
  const max = Math.max(1, goal, ...bars.map((b) => b.value));
  return (
    <div className="bars" role="img" aria-label={bars.map((b) => `${b.label}: ${b.value}`).join(', ')}>
      {bars.map((b, i) => <div key={i} className={b.hi ? 'on' : ''}><i style={{ height: b.value ? Math.max(6, (84 * b.value) / max) : 2 }} /><span>{b.label}</span></div>)}
    </div>
  );
}
