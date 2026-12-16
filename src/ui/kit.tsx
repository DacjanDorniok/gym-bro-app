import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ICONS, type IconName } from './icons';
import { vibrate } from '../lib/util';

export function Icon({ name, size = 24, style, className }: { name: IconName; size?: number; style?: CSSProperties; className?: string }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={style} className={className} aria-hidden dangerouslySetInnerHTML={{ __html: ICONS[name] }} />;
}

type BtnProps = { children?: ReactNode; icon?: IconName; onClick?: () => void; variant?: 'primary' | 'secondary' | 'ghost' | 'danger'; size?: 'l' | 's'; block?: boolean; disabled?: boolean; glow?: boolean; type?: 'button' | 'submit'; className?: string; busy?: boolean };
export function Button({ children, icon, onClick, variant = 'primary', size = 'l', block, disabled, glow, type = 'button', className = '', busy }: BtnProps) {
  const btn = (
    <button type={type} className={`btn ${variant} ${size === 's' ? 's' : ''} ${block ? 'block' : ''} ${className}`} onClick={() => { vibrate(10); onClick?.(); }} disabled={disabled || busy}>
      {busy ? <span className="spinner" /> : icon && <Icon name={icon} size={size === 's' ? 16 : 18} />}
      {children && <span>{children}</span>}
    </button>
  );
  if (glow && variant === 'primary' && !disabled) return <div className={`glow ${block ? 'grow' : ''}`} style={{ display: block ? 'flex' : 'inline-flex', flex: block ? 1 : undefined }}>{btn}</div>;
  return btn;
}

export function IconBtn({ name, onClick, accent, ghost, size = 20, lg, label, style }: { name: IconName; onClick?: () => void; accent?: boolean; ghost?: boolean; size?: number; lg?: boolean; label: string; style?: CSSProperties }) {
  return (
    <button className={`icon-btn ${accent ? 'accent' : ''} ${ghost ? 'ghost' : ''} ${lg ? 'lg' : ''}`} onClick={() => { vibrate(10); onClick?.(); }} aria-label={label} style={style}>
      <Icon name={name} size={size} />
    </button>
  );
}

export type Ctx = 'home' | 'training' | 'exercise' | 'stats';
export const CTX_ICON: Record<Ctx, IconName> = { home: 'home', training: 'clipboard', exercise: 'dumbbell', stats: 'chart' };

export function Emblem({ ctx, icon, size = 40 }: { ctx: Ctx; icon?: IconName; size?: number }) {
  return (
    <div className="emblem" style={{ width: size, height: size, borderRadius: size / 2, background: `var(--ctx-${ctx}-subtle)`, color: `var(--ctx-${ctx})` }}>
      <Icon name={icon || CTX_ICON[ctx]} size={size / 2} />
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
      {onBack ? <IconBtn name={backIcon} onClick={onBack} label="Back" /> : <div style={{ width: 40 }} />}
      <div className="hdr-mid">
        {pill}
        <div className="h3 ellipsis" style={{ maxWidth: '100%' }}>{title}</div>
      </div>
      {right ?? <div style={{ width: 40 }} />}
    </div>
  );
}

export function LargeHeader({ ctx, title, sub, right }: { ctx: Ctx; title: string; sub?: string; right?: ReactNode }) {
  return (
    <div className="hdr-large">
      <Emblem ctx={ctx} />
      <div className="grow col">
        <div className="h1">{title}</div>
        {sub && <div className="body-s t-muted">{sub}</div>}
      </div>
      {right}
    </div>
  );
}

export function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return <button className={`toggle ${on ? 'on' : ''}`} role="switch" aria-checked={on} aria-label={label} onClick={() => { vibrate(10); onChange(!on); }} />;
}

export function Sheet({ onClose, children, title }: { onClose: () => void; children: ReactNode; title?: string }) {
  return createPortal(
    <div className="scrim" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="grab" />
        {title && <div className="h3" style={{ marginBottom: 16 }}>{title}</div>}
        <div className="sheet-body">{children}</div>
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
      <div className="h3">{title}</div>
      {text && <div className="body-m t-secondary">{text}</div>}
      <div className="col gap-8">
        <Button variant={danger ? 'danger' : 'primary'} block onClick={() => { onConfirm(); onClose(); }}>{confirm}</Button>
        <Button variant="ghost" block onClick={onClose}>Cancel</Button>
      </div>
    </Dialog>
  );
}

export function ActionSheet({ onClose, actions, title }: { onClose: () => void; title?: string; actions: { label: string; sub?: string; icon: IconName; danger?: boolean; onClick: () => void }[] }) {
  return (
    <Sheet onClose={onClose} title={title}>
      <div className="list">
        {actions.map((a) => (
          <button key={a.label} className="list-row tap" onClick={() => { onClose(); a.onClick(); }} style={{ background: 'var(--bg-raised)', minHeight: 56 }}>
            <span className="lead" style={{ width: 32, height: 32, background: a.danger ? 'var(--danger-subtle)' : 'var(--bg-surface)', color: a.danger ? 'var(--danger)' : 'var(--text-primary)' }}><Icon name={a.icon} size={18} /></span>
            <span className="grow col">
              <span className="body-m-strong" style={{ color: a.danger ? 'var(--danger)' : undefined }}>{a.label}</span>
              {a.sub && <span className="body-s t-muted">{a.sub}</span>}
            </span>
          </button>
        ))}
      </div>
    </Sheet>
  );
}

/** A5-style big stepper. */
export function BigStepper({ kind, label, value, step, onChange, decimals = 2 }: { kind: 'weight' | 'reps'; label: string; value: number; step: number; onChange: (v: number) => void; decimals?: number }) {
  const [text, setText] = useState(String(value));
  const focused = useRef(false);
  useEffect(() => { if (!focused.current) setText(String(value)); }, [value]);
  const set = (v: number) => { const r = Math.max(0, Math.round(v * 10 ** decimals) / 10 ** decimals); onChange(r); setText(String(r)); };
  const repeat = useRef<number | undefined>(undefined);
  const press = (d: number) => {
    vibrate(8); let v = value + d; set(v);
    let n = 0;
    repeat.current = window.setTimeout(function tick() { n++; v += d; set(v); repeat.current = window.setTimeout(tick, n > 6 ? 60 : 120); }, 450);
  };
  const release = () => window.clearTimeout(repeat.current);
  return (
    <div className={`stepper ${kind}`}>
      <button className="sbtn minus" aria-label={`Decrease ${label}`} onPointerDown={() => press(-step)} onPointerUp={release} onPointerLeave={release} onPointerCancel={release} onContextMenu={(e) => e.preventDefault()}><Icon name="minus" /></button>
      <div className="sval">
        <span className="label-s t-muted">{label}</span>
        <input inputMode={decimals ? 'decimal' : 'numeric'} value={text} aria-label={label}
          onFocus={(e) => { focused.current = true; e.target.select(); }}
          onBlur={() => { focused.current = false; const v = parseFloat(text.replace(',', '.')); set(isNaN(v) ? value : v); }}
          onChange={(e) => setText(e.target.value)} />
      </div>
      <button className="sbtn plus" aria-label={`Increase ${label}`} onPointerDown={() => press(step)} onPointerUp={release} onPointerLeave={release} onPointerCancel={release} onContextMenu={(e) => e.preventDefault()}><Icon name="plus" /></button>
    </div>
  );
}

export function MiniStepper({ value, step, onChange, label, decimals = 2 }: { value: number; step: number; onChange: (v: number) => void; label: string; decimals?: number }) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  const set = (v: number) => onChange(Math.max(0, Math.round(v * 10 ** decimals) / 10 ** decimals));
  return (
    <div className="mini-stepper">
      <button aria-label={`Decrease ${label}`} onClick={() => set(value - step)}><Icon name="minus" size={16} /></button>
      <input inputMode="decimal" value={text} aria-label={label} onFocus={(e) => e.target.select()} onChange={(e) => setText(e.target.value)} onBlur={() => { const v = parseFloat(text.replace(',', '.')); set(isNaN(v) ? value : v); }} />
      <button aria-label={`Increase ${label}`} onClick={() => set(value + step)}><Icon name="plus" size={16} /></button>
    </div>
  );
}

export function Empty({ ctx, icon, title, text, action }: { ctx: Ctx; icon?: IconName; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="empty">
      <Emblem ctx={ctx} icon={icon} size={56} />
      <div className="h3">{title}</div>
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
export function LineChart({ points, height = 144, color = 'var(--accent)', unit = '' }: { points: { x: number; y: number; label?: string }[]; height?: number; color?: string; unit?: string }) {
  const W = 320, H = height, pad = { l: 8, r: 8, t: 12, b: 20 };
  if (points.length < 2) return <div className="body-s t-muted" style={{ height: H, display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>Log this a couple of times to see your progress line.</div>;
  const xs = points.map((p) => p.x), ys = points.map((p) => p.y);
  const x0 = Math.min(...xs), x1 = Math.max(...xs); let y0 = Math.min(...ys), y1 = Math.max(...ys);
  if (y0 === y1) { y0 -= 1; y1 += 1; } const span = y1 - y0; y0 -= span * 0.15; y1 += span * 0.1;
  const X = (x: number) => pad.l + ((x - x0) / (x1 - x0 || 1)) * (W - pad.l - pad.r);
  const Y = (y: number) => pad.t + (1 - (y - y0) / (y1 - y0)) * (H - pad.t - pad.b);
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${X(p.x).toFixed(1)},${Y(p.y).toFixed(1)}`).join(' ');
  const last = points[points.length - 1];
  const id = 'g' + Math.random().toString(36).slice(2, 8);
  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} width="100%" height={H} preserveAspectRatio="none" style={{ overflow: 'visible' }}>
      <defs><linearGradient id={id} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={color} stopOpacity=".28" /><stop offset="1" stopColor={color} stopOpacity="0" /></linearGradient></defs>
      {[0.25, 0.5, 0.75].map((f) => <line key={f} x1={pad.l} x2={W - pad.r} y1={pad.t + f * (H - pad.t - pad.b)} y2={pad.t + f * (H - pad.t - pad.b)} stroke="var(--border-subtle)" strokeWidth="1" vectorEffect="non-scaling-stroke" />)}
      <path d={`${d} L${X(last.x)},${H - pad.b} L${X(points[0].x)},${H - pad.b} Z`} fill={`url(#${id})`} />
      <path d={d} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      <circle cx={X(last.x)} cy={Y(last.y)} r="4" fill="var(--bg-base)" stroke={color} strokeWidth="2" vectorEffect="non-scaling-stroke" />
      {points[0].label && <text x={pad.l} y={H - 4}>{points[0].label}</text>}
      {last.label && <text x={W - pad.r} y={H - 4} textAnchor="end">{last.label}</text>}
      <text x={W - pad.r} y={Math.max(10, Y(last.y) - 10)} textAnchor="end" style={{ fill: 'var(--text-primary)', fontWeight: 600 }}>{Math.round(last.y * 100) / 100}{unit}</text>
    </svg>
  );
}

export function BarChart({ bars, goal, color = 'var(--accent)', height = 144 }: { bars: { label: string; value: number; hi?: boolean }[]; goal?: number; color?: string; height?: number }) {
  const max = Math.max(1, goal || 0, ...bars.map((b) => b.value));
  return (
    <div style={{ display: 'flex', alignItems: 'flex-end', gap: 8, height, position: 'relative' }}>
      {goal ? <div style={{ position: 'absolute', left: 0, right: 0, bottom: 24 + ((height - 24) * goal) / max, borderTop: '1px dashed var(--border-default)' }} /> : null}
      {bars.map((b, i) => (
        <div key={i} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, height: '100%', justifyContent: 'flex-end' }}>
          <span className="label-s" style={{ color: b.hi ? 'var(--text-primary)' : 'var(--text-muted)' }}>{b.value || ''}</span>
          <div style={{ width: '100%', height: Math.max(4, ((height - 48) * b.value) / max), borderRadius: 6, background: b.hi ? color : 'var(--bg-raised)' }} />
          <span className="label-s" style={{ color: b.hi ? 'var(--text-primary)' : 'var(--text-muted)' }}>{b.label}</span>
        </div>
      ))}
    </div>
  );
}
