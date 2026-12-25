import { useRef, useState } from 'react';
import { useStore } from '../store';
import { useNav } from '../nav';
import { supabase, localSignOut } from '../lib/cloud';
import { clearUserDb } from '../lib/db';
import { Button, Confirm, Emblem, Icon, MiniStepper, NavHeader, Section } from '../ui/kit';
import type { Profile as P, Rec } from '../lib/types';
import { relDay, ymd } from '../lib/util';
import { isAndroidApp, toNative } from '../native';

export function Profile({ onSignOut }: { onSignOut: () => void }) {
  const store = useStore();
  const nav = useNav();
  const p = store.profile;
  const [name, setName] = useState(p.name);
  const [out, setOut] = useState(false);
  const [restore, setRestore] = useState<Rec[] | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const set = (patch: Partial<P>) => store.save('profile', 'profile', { ...p, ...patch });

  const exportData = () => {
    const text = JSON.stringify({ app: 'gym-bro', version: 1, exportedAt: new Date().toISOString(), records: store.allRecs() }, null, 1);
    if (isAndroidApp) { toNative({ type: 'saveFile', name: `gym-bro-backup-${ymd()}.json`, text }); return; }
    const blob = new Blob([text], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `gym-bro-backup-${ymd()}.json`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  const pick = async (f: File) => {
    try { const j = JSON.parse(await f.text()); if (j.app !== 'gym-bro' || !Array.isArray(j.records)) throw new Error(); setRestore(j.records); }
    catch { store.toast('That file isn’t a Gym Bro backup'); }
  };
  const signOut = async () => {
    await store.syncNow();
    if (supabase && !store.user.local) await supabase.auth.signOut(); else localSignOut();
    onSignOut();
  };
  const syncText = store.user.local ? 'Saved on this phone only' : store.sync === 'syncing' ? 'Syncing…' : store.sync === 'offline' ? 'Offline: changes are saved and will sync later' : store.sync === 'error' ? 'Sync problem: tap to retry' : store.lastSynced ? `Synced ${relDay(store.lastSynced).toLowerCase()} at ${new Date(store.lastSynced).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}` : 'Cloud sync on';

  return (
    <>
      <div className="band home" />
      <div className="statusbar-space" />
      <NavHeader title="Profile" onBack={nav.pop} />
      <div className="content">
        <div className="row gap-16">
          <Emblem ctx="home" icon="user" size={56} />
          <div className="col grow" style={{ minWidth: 0 }}><span className="h2 ellipsis">{p.name || 'You'}</span><span className="body-s t-muted ellipsis">{store.user.email}</span></div>
        </div>
        <button className="card row gap-12 tap" style={{ textAlign: 'left' }} onClick={() => store.syncNow()}>
          <span className={store.sync === 'error' ? 't-danger' : 't-accent'}>{store.sync === 'syncing' ? <span className="spinner" /> : <Icon name={store.user.local ? 'lock' : store.sync === 'error' ? 'warning' : 'check'} size={20} />}</span>
          <span className="grow col"><span className="body-m-strong">{store.user.local ? 'Phone-only account' : 'Cloud backup'}</span><span className="body-s t-muted">{syncText}</span></span>
        </button>

        <Section title="Settings" />
        <label className="field"><span>Your name</span><input className="input" value={name} onChange={(e) => setName(e.target.value)} onBlur={() => name.trim() && name !== p.name && set({ name: name.trim() })} /></label>
        <div className="card col gap-16">
          <div className="row between"><span className="col"><span className="body-m">Weekly goal</span><span className="body-s t-muted">Trainings per week</span></span><MiniStepper value={p.weekGoal} step={1} decimals={0} label="Weekly goal" onChange={(v) => set({ weekGoal: Math.min(14, Math.max(1, v)) })} /></div>
          <div className="divider" />
          <div className="row between"><span className="col"><span className="body-m">Default rest</span><span className="body-s t-muted">Seconds between sets</span></span><MiniStepper value={p.restDefault} step={15} decimals={0} label="Default rest" onChange={(v) => set({ restDefault: Math.min(600, v) })} /></div>
          <div className="divider" />
          <div className="row between"><span className="col"><span className="body-m">Weight step</span><span className="body-s t-muted">kg per tap on + / −</span></span>
            <div className="row gap-4">{[1, 1.25, 2.5, 5].map((v) => <button key={v} className={`chip ${p.weightStep === v ? 'on' : ''}`} style={{ padding: '0 10px' }} onClick={() => set({ weightStep: v })}>{v}</button>)}</div>
          </div>
        </div>

        {isAndroidApp && (
          <button className="card row gap-12 tap" style={{ textAlign: 'left' }} onClick={() => toNative({ type: 'addWidget' })}>
            <span className="lead" style={{ background: 'var(--accent-subtle)', color: 'var(--accent)' }}><Icon name="plus" size={20} /></span>
            <span className="row-text"><span className="body-m-strong">Add the widget</span><span className="body-s t-muted">Log sets and see your rest time on the Home Screen</span></span>
          </button>
        )}

        <Section title="Your data" />
        <div className="info-box">{pl(store.sessions.length, 'training')}, {pl(store.plans.length, 'plan')}, {pl(store.exercises.length, 'exercise')} and {pl(store.weights.length, 'weight entry', 'weight entries')}.</div>
        <div className="row gap-8">
          <Button block variant="secondary" size="s" icon="share" onClick={exportData}>Export backup</Button>
          <Button block variant="secondary" size="s" icon="import" onClick={() => file.current?.click()}>Restore backup</Button>
        </div>
        <input ref={file} type="file" accept="application/json,.json" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) pick(f); e.target.value = ''; }} />

        <div style={{ marginTop: 16 }} className="col gap-8">
          <Button block variant="danger" onClick={() => setOut(true)}>Sign out</Button>
          <div className="body-s t-muted" style={{ textAlign: 'center' }}>Gym Bro · v{__APP_VERSION__}</div>
          <div className="label-s" style={{ textAlign: 'center', color: 'var(--text-disabled)' }}>{screenInfo()}</div>
        </div>
      </div>
      {out && <Confirm title="Sign out?" text={store.user.local ? 'Your data stays on this phone. Sign in again with the same email and password to get it back.' : 'Your data is backed up in your account. Sign in again on any device to get it back.'} confirm="Sign out" onClose={() => setOut(false)} onConfirm={signOut} />}
      {restore && <Confirm title="Restore this backup?" text={`This replaces everything in your account with the ${restore.length} items from the backup file.`} confirm="Restore" onClose={() => setRestore(null)} onConfirm={async () => { await store.replaceAll(restore); store.toast('Backup restored'); }} />}
    </>
  );
}

export { clearUserDb };
const pl = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`;

function screenInfo() {
  const st = (navigator as unknown as { standalone?: boolean }).standalone || window.matchMedia('(display-mode: standalone)').matches;
  const probe = document.createElement('div');
  probe.style.cssText = 'position:fixed;top:0;left:0;padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom);visibility:hidden';
  document.body.appendChild(probe);
  const cs = getComputedStyle(probe); const sat = cs.paddingTop, sab = cs.paddingBottom; probe.remove();
  return `screen ${window.screen.width}×${window.screen.height} · view ${window.innerWidth}×${window.innerHeight} · app ${getComputedStyle(document.documentElement).getPropertyValue('--app-h') || '–'} · safe ${parseInt(sat)}/${parseInt(sab)} · ${st ? 'home screen' : 'browser'}`;
}
