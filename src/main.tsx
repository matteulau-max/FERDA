import React from 'react'
import ReactDOM from 'react-dom/client'
import { startFerdaSession } from './lib/ferdaAuth'
import App from './App'
import './index.css'

void startFerdaSession().then(() =>
  ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>,
  ),
)
