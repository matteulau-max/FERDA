import {Agents} from './pages/Agents'
import { useEffect, useState } from 'react'
import { authConfig, saveFerdaSession, useFerdaSession } from './lib/ferdaAuth'
import { BrowserRouter, Routes, Route } from 'react-router-dom'
import { Leaderboard } from './pages/Leaderboard'
import { Scorecard } from './pages/Scorecard'
import { Manual } from './pages/Manual'
import { NewTournament } from './pages/NewTournament'
import { Setup } from './pages/Setup'
import { QuickMatch } from './pages/QuickMatch'
import { Clubhouse } from './pages/Clubhouse'
import { RoadToFerda } from './pages/RoadToFerda'
import { QuestionnaireResults } from './pages/QuestionnaireResults'
import { questionnaireResultsPath } from './lib/questionnaire'
import { Tournaments } from './pages/Tournaments'
import { History } from './pages/History'
import { Organizer } from './pages/Organizer'
import { EventInfoPage } from './pages/EventInfo'
import { EventRegistration } from './pages/EventRegistration'
import { PlayerProfile } from './pages/PlayerProfile'
import { RangefinderPage } from './components/rangefinder/Rangefinder'

function PasswordRecovery({ token, invalid }: { token: string | null; invalid: boolean }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState(invalid ? 'This reset link is invalid or expired. Request a new one below.' : '')
  const [done, setDone] = useState(false)
  useEffect(() => {
    if (window.location.hash) window.history.replaceState(null, '', '/reset-password')
  }, [])
  async function submit() {
    setBusy(true)
    setNotice('')
    try {
      const { base, key } = authConfig()
      const res = await fetch(base + (token ? '/auth/v1/user' : '/auth/v1/recover?redirect_to=' + encodeURIComponent(window.location.origin + '/')), {
        method: token ? 'PUT' : 'POST',
        headers: { apikey: key, 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
        body: JSON.stringify(token ? { password } : { email: email.trim() }),
      })
      if (!res.ok) {
        if (res.status === 429) throw new Error('Too many requests. Try again later.')
        if (!token && res.status === 404) { setDone(true); return }
        throw new Error(token ? 'Unable to update password. Check the password requirements or request a new reset link.' : 'Unable to send a reset email. Try again later.')
      }
      if (token) { saveFerdaSession(null); setPassword(''); setConfirm('') }
      setDone(true)
    } catch (e) { setNotice(e instanceof Error ? e.message : 'Password recovery failed.') }
    finally { setBusy(false) }
  }
  return <main className="min-h-screen bg-[#FDF8E8] p-5"><section className="max-w-md mx-auto bg-white border rounded-xl p-5 space-y-4">
    <h1 className="text-xl font-semibold text-[#006747]">{token ? 'Choose a new password' : 'Reset your Ferda password'}</h1>
    {done ? <p role="status">{token ? 'Password updated. Return to Ferda and sign in with your new password.' : 'If an account exists for that address, check your inbox for a password reset link.'}</p> : <form className="space-y-3" onSubmit={e => { e.preventDefault(); void submit() }}>
      {token ? <>
        <label className="block">New password<input required minLength={8} type="password" autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} className="block w-full border rounded-lg p-3" /></label>
        <label className="block">Confirm password<input required minLength={8} type="password" autoComplete="new-password" value={confirm} onChange={e => setConfirm(e.target.value)} className="block w-full border rounded-lg p-3" /></label>
      </> : <label className="block">Email address<input required type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} className="block w-full border rounded-lg p-3" /></label>}
      <button disabled={busy || (token ? password.length < 8 || password !== confirm : !email.includes('@'))} className="w-full bg-[#006747] text-white rounded-lg p-3 disabled:opacity-50">{token ? 'Update password' : 'Send reset email'}</button>
    </form>}
    {notice && <p role="status">{notice}</p>}
    <a className="underline text-[#006747]" href={token && !done ? '/reset-password' : '/'}>{token && !done ? 'Request another reset link' : 'Back to Ferda'}</a>
  </section></main>
}

export default function App() {
  const loginId = useFerdaSession()?.loginId
  const [recovery] = useState(() => {
    const hash = new URLSearchParams(window.location.hash.slice(1))
    const isRecovery = hash.get('type') === 'recovery'
    const invalid = hash.has('error') || hash.has('error_code')
    return { active: isRecovery || window.location.pathname === '/reset-password', token: isRecovery && !invalid ? hash.get('access_token') : null, invalid: invalid || (isRecovery && !hash.get('access_token')) }
  })
  if (recovery.active) return <PasswordRecovery token={recovery.token} invalid={recovery.invalid} />
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Clubhouse key={loginId} />} />
        <Route path="/tournaments" element={<Tournaments key={loginId} />} />
        <Route path="/play" element={<QuickMatch />} />
        <Route path="/clubhouse" element={<Clubhouse key={loginId} />} />
        <Route path="/road-to-ferda" element={<RoadToFerda key={loginId} />} />
        <Route path={questionnaireResultsPath} element={<QuestionnaireResults key={loginId} />} />
        <Route path="/new" element={<NewTournament />} />
        <Route path="/history" element={<History />} />
        <Route path="/agents" element={<Agents />} />
        <Route path="/profile" element={<PlayerProfile key={loginId} />} />
        <Route path="/rangefinder" element={<RangefinderPage />} />

        {/* The default tournament — keeps existing links and bookmarks working.
            Its leaderboard has moved to /t/<slug>. */}
        <Route path="/manual" element={<Manual />} />
        <Route path="/setup" element={<Setup />} />
        <Route path="/match/:matchId" element={<Scorecard />} />

        {/* A specific tournament, once more than one exists */}
        <Route path="/t/:slug" element={<Leaderboard />} />
        <Route path="/t/:slug/manual" element={<Manual />} />
        <Route path="/t/:slug/setup" element={<Setup />} />
        <Route path="/t/:slug/organizer" element={<Organizer key={loginId} />} />
        <Route path="/t/:slug/info" element={<EventInfoPage />} />
        <Route path="/t/:slug/register" element={<EventRegistration key={loginId} />} />
        <Route path="/t/:slug/rangefinder" element={<RangefinderPage />} />
        <Route path="/t/:slug/match/:matchId" element={<Scorecard />} />
      </Routes>
    </BrowserRouter>
  )
}
