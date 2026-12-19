import { useEffect, useState } from 'react'

export type FerdaSession = {
  loginId?: string
  access_token: string
  refresh_token: string
  expires_at: number
}
export const sessionKey = 'ferda-organizer-session'
const base = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.replace(/\/$/, '') || ''
const key = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) || ''

const migrated = sessionKey + '-migrated'
const changed = 'ferda-auth-changed'
let memory: FerdaSession | null | undefined

function readSession(): FerdaSession | null {
  if (memory !== undefined) return memory
  try {
    const session = JSON.parse(localStorage.getItem(sessionKey) || 'null')
    return session?.access_token && Number.isFinite(session.expires_at) ? session : null
  } catch {
    return null
  }
}

export function getFerdaSession(): FerdaSession | null {
  const session = readSession()
  return session && session.expires_at * 1000 > Date.now() ? session : null
}

function persist(session: FerdaSession | null) {
  try {
    if (session) localStorage.setItem(sessionKey, JSON.stringify(session))
    else localStorage.removeItem(sessionKey)
    memory = undefined
  } catch {
    // Browsers with storage disabled can still sign in for this page.
    memory = session
  }
  window.dispatchEvent(new Event(changed))
}

export function saveFerdaSession(session: FerdaSession | null) {
  persist(session && { ...session, loginId: crypto.randomUUID() })
  schedule()
}

function migrateTab() {
  try {
    const old = sessionStorage.getItem(sessionKey)
    sessionStorage.removeItem(sessionKey)
    if (localStorage.getItem(migrated)) return
    localStorage.setItem(migrated, '1')
    if (!old || readSession()) return
    const session = JSON.parse(old)
    if (session?.access_token && Number.isFinite(session.expires_at)) saveFerdaSession(session)
  } catch {
    /* Storage may be unavailable. */
  }
}

let timer: number
let pending: Promise<void> | undefined

function schedule() {
  window.clearTimeout(timer)
  const session = readSession()
  if (!session) return
  const remaining = session.expires_at * 1000 - Date.now()
  if (!session.refresh_token && remaining <= 0) return
  const delay = session.refresh_token ? Math.max(10000, remaining - 60000) : remaining
  timer = window.setTimeout(checkSession, Math.min(delay, 2147483647))
}

async function renew() {
  // Re-read after acquiring the lock. Another tab may have rotated the token.
  const current = readSession()
  if (!current?.refresh_token || current.expires_at * 1000 > Date.now() + 60000) return
  const { base, key } = authConfig()
  const controller = new AbortController()
  const timeout = window.setTimeout(() => controller.abort(), 8000)
  try {
    const response = await fetch(base + '/auth/v1/token?grant_type=refresh_token', {
      method: 'POST',
      headers: { apikey: key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: current.refresh_token }),
      signal: controller.signal,
      cache: 'no-store',
    })
    const body = await response.json()
    // A late response must never undo sign-out or replace a new login.
    if (readSession()?.refresh_token !== current.refresh_token) return
    if ([400, 401, 403].includes(response.status)) return persist(null)
    if (!response.ok || !body.access_token || !body.refresh_token || !(body.expires_in > 0)) return
    persist({
      loginId: current.loginId,
      access_token: body.access_token,
      refresh_token: body.refresh_token,
      expires_at: Math.floor(Date.now() / 1000) + Number(body.expires_in),
    })
  } finally {
    window.clearTimeout(timeout)
  }
}

async function checkSession() {
  if (pending) return pending
  const session = readSession()
  if (!session?.refresh_token || session.expires_at * 1000 > Date.now() + 60000) {
    if (session && !getFerdaSession()) persist(null)
    schedule()
    return
  }
  pending = (navigator.locks ? navigator.locks.request(sessionKey, renew) : renew())
    .then(() => undefined)
    .catch(() => {
      /* Keep the refresh token through connectivity failures. */
    })
    .finally(() => {
      pending = undefined
      if (!getFerdaSession()) window.dispatchEvent(new Event(changed))
      schedule()
    })
  return pending
}

export async function startFerdaSession() {
  migrateTab()
  window.addEventListener('storage', (event) => {
    if (event.key !== sessionKey && event.key !== null) return
    window.dispatchEvent(new Event(changed))
    void checkSession()
  })
  window.addEventListener('online', checkSession)
  window.addEventListener('pageshow', checkSession)
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) void checkSession()
  })
  const hash = new URLSearchParams(location.hash.slice(1))
  if (location.pathname === '/reset-password' || hash.get('type') === 'recovery') return
  consumeAuthCallback()
  // Only wait on cold start when an expired login needs restoring.
  if (!getFerdaSession()) await checkSession()
  else void checkSession()
}

export function consumeAuthCallback(): FerdaSession | null {
  const hash = new URLSearchParams(window.location.hash.slice(1))
  const access = hash.get('access_token')
  const refresh = hash.get('refresh_token')
  if (access && refresh && hash.get('token_type') === 'bearer') {
    const expires = Number(hash.get('expires_in') || 3600)
    const session = {
      access_token: access,
      refresh_token: refresh,
      expires_at: Math.floor(Date.now() / 1000) + expires,
    }
    window.history.replaceState(null, '', window.location.pathname + window.location.search)
    saveFerdaSession(session)
    return session
  }
  return getFerdaSession()
}
export function useFerdaSession() {
  const [session, setSession] = useState<FerdaSession | null>(getFerdaSession)
  useEffect(() => {
    const changed = () => setSession(getFerdaSession())
    changed()
    window.addEventListener('ferda-auth-changed', changed)
    return () => window.removeEventListener('ferda-auth-changed', changed)
  }, [])
  return session
}
export function authConfig() {
  if (!base || !key) throw new Error('Sign-in is not configured on this deployment.')
  return { base, key }
}
export function redirectHome() {
  return window.location.origin + '/'
}
