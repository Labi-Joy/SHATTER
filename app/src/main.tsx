import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import App from './App'
import { armAudio } from './fx/audio'
import { useGame } from './game/store'
import './index.css'

armAudio()
if (import.meta.env.DEV) Object.assign(window, { __game: { store: useGame } })

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
)
