import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/geist'
import '@fontsource-variable/geist-mono'
import './index.css'
import App from './App.jsx'
import ToastProvider from './components/ui/Toasts.jsx'
import { reveillerServeurs } from './api/client.js'
import { appliquerTheme } from './utils/theme.js'

// Le thème avant le premier affichage : pas d'éclair clair en mode sombre.
appliquerTheme()

// Les serveurs démarrent pendant que l'utilisateur se connecte.
reveillerServeurs()

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ToastProvider>
      <App />
    </ToastProvider>
  </StrictMode>,
)
