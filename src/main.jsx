import React from 'react'
import ReactDOM from 'react-dom/client'
import App from '@/App.jsx'
import '@/index.css'

import { applyAppearance } from '@/lib/appearance'

try { applyAppearance() } catch { /* ignore */ }

// PWA shell: offline start + instant repeat loads. Failures are silent.
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => { /* dev / unsupported */ });
  });
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <App />
)
