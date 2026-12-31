import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import './index.css';
import App from './App';
import { db } from './db';

if (import.meta.env.DEV) (window as unknown as { db: typeof db }).db = db;

// Updates: check for a new version on launch, whenever the app comes back to the
// foreground (iPhone keeps home-screen apps alive in the background), and every 10 minutes.
// A new version installs, takes over right away, and the page reloads onto it.
const updateSW = registerSW({
  immediate: true,
  onRegisteredSW(_url, reg) {
    if (!reg) return;
    const check = () => {
      if (navigator.onLine) reg.update().catch(() => {});
    };
    document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && check());
    setInterval(check, 10 * 60 * 1000);
  },
  onNeedRefresh() {
    updateSW(true);
  },
});

// iPhone only shows pressed styles (:active) on pages that listen for touches.
document.addEventListener('touchstart', () => {}, { passive: true });

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
