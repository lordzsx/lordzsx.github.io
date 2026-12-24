import ReactDOM from 'react-dom/client';
import '@/index.css';
import '@/styles/type.css';
import '@/styles/motion.css';
import { applyAppearance } from '@/lib/appearance';
import { applyLang } from '@/lib/i18n';
import App from './App';
import brand from './brand.json';

try { applyAppearance(); } catch { /* defaults */ }
try { applyLang(); } catch { /* defaults */ }

// GitHub Pages has one page per folder; 404.html sends deeper addresses here.
const deep = new URLSearchParams(window.location.search).get('goto');
if (deep?.startsWith('/') && !deep.startsWith('//')) window.history.replaceState(null, '', `/${brand.slug}${deep}`);

window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault();
  const last = Number(sessionStorage.getItem('zord_chunk_reload_at') || 0);
  if (Date.now() - last < 30000) return;
  sessionStorage.setItem('zord_chunk_reload_at', String(Date.now()));
  window.location.reload();
});
if ('serviceWorker' in navigator && window.location.protocol === 'https:') {
  window.addEventListener('load', () => { navigator.serviceWorker.register(`/${brand.slug}/sw.js`).catch(() => {}); });
}
ReactDOM.createRoot(document.getElementById('root')).render(<App />);
