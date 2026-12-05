import React from 'react'
import ReactDOM from 'react-dom/client'
import App from '@/App.jsx'
import '@/index.css'

import { applyAppearance } from '@/lib/appearance'

try { applyAppearance() } catch { /* ignore */ }

ReactDOM.createRoot(document.getElementById('root')).render(
  <App />
)
