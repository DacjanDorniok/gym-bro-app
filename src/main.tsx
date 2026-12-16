import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import App from './App';
import { registerSW } from 'virtual:pwa-register';

// Install updates as soon as they are found and reload, so the home-screen app never stays on an old version.
const updateSW = registerSW({ immediate: true, onRegisteredSW(_url, reg) { if (!reg) return; const check = () => reg.update().catch(() => {}); setInterval(check, 60 * 60 * 1000); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); }); } });
void updateSW;

// iOS home-screen apps report a viewport that is shorter than the screen by the
// status bar height, while still drawing from the very top. Size the app to the
// real screen height in standalone mode so nothing is pushed up.
function fitViewport() {
  const standalone = (navigator as unknown as { standalone?: boolean }).standalone || window.matchMedia('(display-mode: standalone)').matches;
  const portrait = window.innerHeight >= window.innerWidth;
  const h = standalone && portrait ? Math.max(window.innerHeight, window.screen.height) : window.innerHeight;
  document.documentElement.style.setProperty('--app-h', h + 'px');
}
fitViewport();
window.addEventListener('resize', fitViewport);
window.addEventListener('orientationchange', () => setTimeout(fitViewport, 300));
// After the keyboard closes, iOS can leave the page scrolled; reset it.
window.addEventListener('focusout', () => setTimeout(() => { if (!document.activeElement || document.activeElement === document.body) window.scrollTo(0, 0); }, 50));

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
