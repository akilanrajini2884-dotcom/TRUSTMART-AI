import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './index.css';

declare global {
  interface Window {
    __tmBooted?: boolean;
    __tmShowBootError?: (msg: string) => void;
    __tmResetCacheAndReload?: () => void;
  }
}

// Self-heal if a mobile browser has an outdated cached index.html referencing old hashed chunks
const PRELOAD_RELOAD_KEY = 'trustmark_preload_reload_ts';
window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault();
  try {
    const last = Number(sessionStorage.getItem(PRELOAD_RELOAD_KEY) || '0');
    const now = Date.now();
    if (!last || now - last > 10_000) {
      sessionStorage.setItem(PRELOAD_RELOAD_KEY, String(now));
      window.location.reload();
    }
  } catch {
    window.location.reload();
  }
});

try {
  const rootEl = document.getElementById('root');
  if (!rootEl) {
    throw new Error('Root mount element #root not found.');
  }
  createRoot(rootEl).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
  window.__tmBooted = true;
} catch (err) {
  const message = err instanceof Error ? err.message : String(err);
  if (typeof window !== 'undefined' && window.__tmShowBootError) {
    window.__tmShowBootError(message);
  }
}
