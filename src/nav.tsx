import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';

export type Tab = 'home' | 'exercises' | 'training' | 'stats';
export type Route =
  | { name: 'plan'; id: string }
  | { name: 'planEdit'; id?: string; addExerciseId?: string }
  | { name: 'exercise'; id: string }
  | { name: 'exerciseEdit'; id?: string }
  | { name: 'live' }
  | { name: 'summary'; id: string }
  | { name: 'sessionDetail'; id: string }
  | { name: 'profile' }
  | { name: 'import' };

interface Nav {
  tab: Tab;
  stack: Route[];
  setTab: (t: Tab) => void;
  push: (r: Route) => void;
  pop: () => void;
  replace: (r: Route) => void;
  reset: (t?: Tab) => void;
  statsTab: string;
  setStatsTab: (s: string) => void;
  exFilter: { q: string; muscle: string };
  setExFilter: (f: { q: string; muscle: string }) => void;
}

const NavCtx = createContext<Nav | null>(null);
export const useNav = () => { const n = useContext(NavCtx); if (!n) throw new Error('no nav'); return n; };

export function NavProvider({ children }: { children: ReactNode }) {
  const [tab, setTabS] = useState<Tab>('home');
  const [stack, setStack] = useState<Route[]>([]);
  const [statsTab, setStatsTab] = useState('Overview');
  const [exFilter, setExFilter] = useState({ q: '', muscle: 'All' });
  const setTab = useCallback((t: Tab) => { setTabS(t); setStack([]); }, []);
  const push = useCallback((r: Route) => setStack((s) => [...s, r]), []);
  const pop = useCallback(() => setStack((s) => s.slice(0, -1)), []);
  const replace = useCallback((r: Route) => setStack((s) => [...s.slice(0, -1), r]), []);
  const reset = useCallback((t?: Tab) => { setStack([]); if (t) setTabS(t); }, []);
  return <NavCtx.Provider value={{ tab, stack, setTab, push, pop, replace, reset, statsTab, setStatsTab, exFilter, setExFilter }}>{children}</NavCtx.Provider>;
}
