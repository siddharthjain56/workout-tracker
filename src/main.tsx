import React from 'react'
import ReactDOM from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import App from './App'
import './index.css'
import { seed } from './lib/seed'
import { initSync } from './lib/sync'
import { db } from './lib/db'

registerSW({ immediate: true })

// Ask the browser not to evict our offline data.
navigator.storage?.persist?.()

seed()
  .then(initSync)
  .catch((e) => console.error(e))
  .finally(() => {
    ReactDOM.createRoot(document.getElementById('root')!).render(
      <React.StrictMode>
        <App />
      </React.StrictMode>,
    )
  })

// Handy for debugging in the browser console.
;(window as unknown as { db: typeof db }).db = db
