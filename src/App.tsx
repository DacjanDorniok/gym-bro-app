import { useEffect, useState } from 'react';
import { supabase, localCurrent, toAppUser, type AppUser } from './lib/cloud';
import { StoreProvider, useStore } from './store';
import { NavProvider, useNav, type Tab } from './nav';
import { AuthScreen } from './screens/Auth';
import { Home } from './screens/Home';
import { Trainings, PlanDetail, PlanEdit, PlanStats } from './screens/Trainings';
import { AddToTraining, Exercises, ExerciseDetail, ExerciseEdit, ExerciseProgress } from './screens/Exercises';
import { Live, Summary, SessionDetail } from './screens/Live';
import { Stats } from './screens/Stats';
import { Profile } from './screens/Profile';
import { ImportScreen } from './screens/Import';
import { Icon, useNow } from './ui/kit';
import type { IconName } from './ui/icons';
import { clock, sessionDuration, unlockAudio } from './lib/util';
import { NativeBridge, toNative } from './native';

export default function App() {
  const [user, setUser] = useState<AppUser | null | undefined>(undefined);
  const [recovery, setRecovery] = useState(false);

  useEffect(() => {
    if (!supabase) { setUser(localCurrent()); return; }
    supabase.auth.getSession().then(({ data }) => setUser(data.session?.user ? toAppUser(data.session.user) : null));
    const { data: sub } = supabase.auth.onAuthStateChange((ev, session) => {
      if (ev === 'PASSWORD_RECOVERY') setRecovery(true);
      if (ev === 'SIGNED_OUT') setUser(null);
      else if (session?.user) setUser((u) => (u && u.id === session.user.id ? u : toAppUser(session.user)));
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    const u = () => unlockAudio();
    window.addEventListener('pointerdown', u, { once: true });
    return () => window.removeEventListener('pointerdown', u);
  }, []);

  useEffect(() => { if (user === null) toNative({ type: 'signedOut' }); }, [user]);

  if (user === undefined) return <div className="app" />;
  if (!user || recovery) return <AuthScreen onUser={(u) => { setRecovery(false); setUser(u); }} recovery={recovery} onRecovered={() => setRecovery(false)} />;
  return (
    <StoreProvider key={user.id} user={user}>
      <NavProvider>
        <Shell onSignOut={() => setUser(null)} />
      </NavProvider>
    </StoreProvider>
  );
}

const TABS: { id: Tab; label: string; icon: IconName }[] = [
  { id: 'home', label: 'Home', icon: 'home' },
  { id: 'exercises', label: 'Exercises', icon: 'dumbbell' },
  { id: 'training', label: 'Training', icon: 'clipboard' },
  { id: 'stats', label: 'Statistics', icon: 'chart' },
];

function Shell({ onSignOut }: { onSignOut: () => void }) {
  const store = useStore();
  const nav = useNav();
  if (!store.ready) return <div className="app" style={{ alignItems: 'center', justifyContent: 'center' }}><span className="spinner t-accent" /></div>;
  const top = nav.stack[nav.stack.length - 1];
  const showNav = !top;
  const showLive = showNav && !!store.active && nav.tab !== 'home'; // Home has its own card for a running training
  return (
    <div className={`app ${showLive ? 'has-live' : ''}`}>
      <div className="screen" key={'tab-' + nav.tab} inert={!!top}>
        {nav.tab === 'home' && <Home />}
        {nav.tab === 'exercises' && <Exercises />}
        {nav.tab === 'training' && <Trainings />}
        {nav.tab === 'stats' && <Stats />}
      </div>
      {nav.stack.map((r, i) => (
        <div key={i + r.name} className={`screen ${r.name === 'live' ? 'live fade-in' : 'push-in'}`} style={{ zIndex: 10 + i }} inert={i < nav.stack.length - 1}>
          {r.name === 'plan' && <PlanDetail id={r.id} />}
          {r.name === 'planEdit' && <PlanEdit id={r.id} addExerciseId={r.addExerciseId} />}
          {r.name === 'exercise' && <ExerciseDetail id={r.id} />}
          {r.name === 'exerciseEdit' && <ExerciseEdit id={r.id} onCreated={r.onCreated} />}
          {r.name === 'exerciseProgress' && <ExerciseProgress id={r.id} />}
          {r.name === 'addToTraining' && <AddToTraining exerciseId={r.exerciseId} />}
          {r.name === 'planStats' && <PlanStats id={r.id} />}
          {r.name === 'live' && <Live />}
          {r.name === 'summary' && <Summary id={r.id} />}
          {r.name === 'sessionDetail' && <SessionDetail id={r.id} />}
          {r.name === 'profile' && <Profile onSignOut={onSignOut} />}
          {r.name === 'import' && <ImportScreen />}
        </div>
      ))}
      {showLive && <LiveBar />}
      {showNav && (
        <nav className="nav">
          {TABS.map((t) => (
            <button key={t.id} className={nav.tab === t.id ? 'on' : ''} onClick={() => nav.setTab(t.id)}>
              <Icon name={t.icon} size={28} />{t.label}
            </button>
          ))}
        </nav>
      )}
      <NativeBridge />
      {store.toastMsg && <div className="toast"><Icon name="check" size={16} style={{ color: 'var(--accent)' }} />{store.toastMsg}</div>}
    </div>
  );
}

function LiveBar() {
  const { active } = useStore();
  const nav = useNav();
  useNow();
  if (!active) return null;
  const e = active.data.entries[active.data.current];
  return (
    <button className="live-bar tap" onClick={() => nav.push({ name: 'live' })}>
      <span className="live-dot" />
      <span className="grow col" style={{ textAlign: 'left', minWidth: 0 }}>
        <span className="label-s t-accent">Live · {active.data.name}</span>
        <span className="body-m-strong ellipsis">{e ? e.name : 'Add an exercise'}</span>
      </span>
      <span className="data-m">{clock(sessionDuration(active.data))}</span>
      <Icon name="chevron-right" size={20} style={{ color: 'var(--text-muted)' }} />
    </button>
  );
}
