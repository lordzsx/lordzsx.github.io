import React from 'react'
import ReactDOM from 'react-dom/client'
import App from '@/App.jsx'
import '@/index.css'

try { if (localStorage.getItem('zord_theme') === 'dim') document.documentElement.classList.add('dim') } catch { /* ignore */ }

ReactDOM.createRoot(document.getElementById('root')).render(
  <App />
)
