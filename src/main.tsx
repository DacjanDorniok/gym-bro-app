import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import App from './App';
import { registerSW } from 'virtual:pwa-register';

// Install updates as soon as they are found and reload, so the home-screen app never stays on an old version.
const updateSW = registerSW({ immediate: true, onRegisteredSW(_url, reg) { if (!reg) return; const check = () => reg.update().catch(() => {}); setInterval(check, 60 * 60 * 1000); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); }); } });
void updateSW;

// Size the app to the area iOS actually gives the web view (it can be shorter
// than the physical screen in home-screen mode).
function fitViewport() {
  document.documentElement.style.setProperty('--app-h', window.innerHeight + 'px');
}
fitViewport();
window.addEventListener('resize', fitViewport);
window.addEventListener('orientationchange', () => setTimeout(fitViewport, 300));
// After the keyboard closes, iOS can leave the page scrolled; reset it.
window.addEventListener('focusout', () => setTimeout(() => { if (!document.activeElement || document.activeElement === document.body) window.scrollTo(0, 0); }, 50));

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
