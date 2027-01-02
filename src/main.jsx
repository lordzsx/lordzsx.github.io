import React from 'react'
import ReactDOM from 'react-dom/client'
import App from '@/App.jsx'
import '@/index.css'
// With the main stylesheet, so the chat can never open bare when a separate file fails to load.
import '@/components/chat/chat.css'
import '@/styles/cards.css'
import '@/styles/news.css'
import '@/styles/motion.css'
import '@/styles/type.css'
import '@/styles/desk.css'
import '@/lib/playerSmarts'

import { applyAppearance } from '@/lib/appearance'
import { applyLang } from '@/lib/i18n'
import { clearRemovedFeature } from '@/lib/removedFeature'
import { startFresh } from '@/lib/lastRoute'
import { isFullBoot } from '@/lib/boot'
import { installGlobalErrorHandlers } from '@/lib/errorMonitor'
import { watchInstall } from '@/lib/installApp'
import { takeAppLine } from '@/lib/appLine'
import { isPreloading } from '@/lib/routePages'
import { seoFor } from '@/lib/seo'

try { applyAppearance() } catch { /* ignore */ }
try { applyLang() } catch { /* ignore */ }

try { clearRemovedFeature() } catch { /* ignore */ }
// /about.html is the same page as /about; the app only knows the short address.
try {
  const short = window.location.pathname.replace(/\/index\.html$/, '/').replace(/\.html$/, '')
  if (short !== window.location.pathname && seoFor(short)) window.history.replaceState(window.history.state, '', short + window.location.search + window.location.hash)
} catch { /* ignore */ }
// Pages put the reader back where they were by themselves.
try { window.history.scrollRestoration = 'manual' } catch { /* ignore */ }
if (isFullBoot) startFresh()
try { installGlobalErrorHandlers() } catch { /* ignore */ }
try { watchInstall() } catch { /* ignore */ }
try { takeAppLine() } catch { /* ignore */ }

// A tab opened before a deploy can still reference the previous hashed chunk
// names. Vite reports the failed dynamic import here; reload once so the tab
// picks up the new index instead of showing an error screen. The timestamp
// guard prevents a reload loop if the chunk is genuinely unavailable.
const CHUNK_RELOAD_KEY = 'zord_chunk_reload_at';
window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault();
  // A page being fetched ahead of time is not needed yet: never reload for it.
  if (isPreloading() && !document.querySelector('[data-route-fallback]')) return;
  try {
    const last = Number(sessionStorage.getItem(CHUNK_RELOAD_KEY) || 0);
    if (Date.now() - last < 30000) return;
    sessionStorage.setItem(CHUNK_RELOAD_KEY, String(Date.now()));
  } catch { /* sessionStorage unavailable: reload without the guard */ }
  window.location.reload();
});

// PWA shell: offline start + instant repeat loads. Failures are silent.
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => { /* dev / unsupported */ });
  });
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <App />
)
