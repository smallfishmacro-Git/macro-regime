import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './taillight/taillight.css'
import './app.css'
import { markEmbedded } from './taillight/embed.js'
import App from './App.jsx'

markEmbedded()
createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
