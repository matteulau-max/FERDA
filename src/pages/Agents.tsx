import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { HomeSignIn } from '../components/HomeSignIn'
import { consumeAuthCallback, useFerdaSession } from '../lib/ferdaAuth'
import { permissions, type Scope } from '../lib/agentScopes'
import { questionnaireTournament } from '../lib/questionnaire'

const primary =
  'min-h-11 bg-[#006747] text-white rounded-lg px-4 disabled:opacity-50'
const field = 'w-full min-h-11 border border-gray-500 rounded-lg p-2'
const link = 'inline-flex items-center min-h-11 underline text-[#006747]'
const endpoint = location.origin + '/api/agents'
type Connection = {
  id: string
  label: string
  scopes: Scope[]
  expires_at: string
}
export function Agents() {
  const session = useFerdaSession()
  useEffect(() => {
    consumeAuthCallback()
  }, [])
  return (
    <div className="min-h-screen bg-[#FDF8E8] pb-16 text-gray-900">
      <header className="bg-[#006747] px-5 py-6 text-white">
        <div className="max-w-lg mx-auto">
          <Link className="underline" to="/profile">
            My Ferda profile
          </Link>
          <h1 className="font-serif italic text-3xl mt-3">Ferda assistant</h1>
        </div>
      </header>
      <main className="p-4 max-w-lg mx-auto space-y-4 break-words">
        {session ? (
          <Panel key={session.access_token} token={session.access_token} />
        ) : (
          <HomeSignIn returnPath={'/agents' + location.search} />
        )}
      </main>
    </div>
  )
}
function Panel({ token }: { token: string }) {
  const params = new URLSearchParams(location.search)
  const oauth = params.has('client_id')
  const allowed = (Object.keys(permissions) as Scope[]).filter(
    (k) => !oauth || (params.get('scope') || 'events').split(' ').includes(k),
  )
  const [scopes, setScopes] = useState<Scope[]>(
    allowed.filter((k) => k === 'events'),
  )
  const [label, setLabel] = useState('')
  const [items, setItems] = useState<Connection[]>([])
  const [secret, setSecret] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [slug, setSlug] = useState(params.get('t') || questionnaireTournament)
  const [question, setQuestion] = useState('')
  const [answer, setAnswer] = useState('')
  const [copied, setCopied] = useState('')
  async function request(body?: object) {
    const response = await fetch('/api/connections', {
      method: body ? 'POST' : 'GET',
      headers: {
        Authorization: 'Bearer ' + token,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    })
    const data = await response.json()
    if (!response.ok || data.error) throw Error(data.error || 'Try again.')
    return data
  }
  async function perform(body?: object) {
    setBusy(true)
    setError('')
    setCopied('')
    try {
      if (body) {
        const data = await request(body)
        if (data.redirect) {
          location.assign(data.redirect)
          return
        }
        if (data.answer) {
          setAnswer(data.answer)
          return
        }
        setSecret(data.token || '')
        setLabel('')
        setScopes(['events'])
      }
      setItems((await request()).connections)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Check your connection.')
    } finally {
      setBusy(false)
    }
  }
  useEffect(() => {
    if (!oauth) void perform()
  }, [])
  function copy(value: string) {
    navigator.clipboard.writeText(value).then(
      () => setCopied(value),
      () => setError('Select the text and copy it manually.'),
    )
  }
  function ask(prompt: string) {
    setAnswer('')
    void perform({ action: 'ask', prompt, slug })
  }
  return (
    <>
      {!oauth && (
        <section className="rounded-xl bg-white p-5 border space-y-3">
          <h2 className="font-semibold text-xl">Ask about your trip</h2>
          <label className="block">
            Tournament slug
            <input
              className={field}
              value={slug}
              onChange={(e) => {
                setSlug(e.target.value)
                setAnswer('')
              }}
              disabled={busy}
            />
          </label>
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              ask(question)
            }}
          >
            <input
              className={field + ' min-w-0'}
              maxLength={500}
              aria-label="Question"
              placeholder="Where are we playing?"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
            />
            <button className={primary} disabled={busy || !question.trim()}>
              Ask
            </button>
          </form>
          <p className="text-sm text-gray-600">
            Ask about public details only. Questions may go to Anthropic. Leave
            out personal information.
          </p>
          <div className="flex flex-wrap gap-x-4">
            {['Latest updates', 'Schedule'].map((q) => (
              <button
                key={q}
                className={link}
                disabled={busy}
                onClick={() => ask(q)}
              >
                {q}
              </button>
            ))}
          </div>
          <p role="status" className="whitespace-pre-wrap">
            {answer}
          </p>
          <Link className={link} to="/road-to-ferda">
            Start or review my 2027 questionnaire →
          </Link>
        </section>
      )}
      {busy && <p role="status">Working…</p>}
      {error && (
        <p role="alert" className="text-red-800">
          {error}
        </p>
      )}
      <section className="bg-white rounded-xl border p-5 space-y-3">
        <h2 className="text-xl font-semibold">
          {oauth ? 'Authorize ' + params.get('client_id') : 'Connected agents'}
        </h2>
        {oauth ? (
          <p>
            Only approve a service you trust. Return to{' '}
            {params.get('redirect_uri')}
          </p>
        ) : (
          <>
            {items.map((item) => (
              <div className="border-b" key={item.id}>
                <strong>{item.label}</strong>
                <p>Expires {new Date(item.expires_at).toLocaleDateString()}</p>
                {item.scopes.map((k) => (
                  <p key={k} className="text-sm">
                    {permissions[k]}
                  </p>
                ))}
                <button
                  className="text-red-800 underline min-h-11"
                  disabled={busy}
                  onClick={() =>
                    void perform({ action: 'revoke', id: item.id })
                  }
                >
                  Disconnect {item.label}
                </button>
              </div>
            ))}
            <p>Use this MCP URL in a compatible assistant.</p>
            <code className="block break-all">{endpoint}</code>
            <div className="flex flex-wrap gap-x-4">
              <button className={link} onClick={() => copy(endpoint)}>
                {copied === endpoint ? 'Copied' : 'Copy MCP URL'}
              </button>
              <a className={link} href={endpoint + '?openapi=1'}>
                OpenAPI schema
              </a>
            </div>
            <p className="text-sm">
              For clients with bearer authentication, create a separate key for
              each assistant. OAuth clients need prior registration.
            </p>
          </>
        )}
        {secret ? (
          <div className="space-y-3">
            <p>
              Shown once. Paste only into your assistant’s secure bearer token
              setting. Never paste into chat.
            </p>
            <code className="block break-all select-all">{secret}</code>
            <button className={primary} onClick={() => copy(secret)}>
              {copied === secret ? 'Copied' : 'Copy key'}
            </button>{' '}
            <button
              className={link}
              onClick={() => {
                setSecret('')
                setCopied('')
              }}
            >
              Done
            </button>
          </div>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              void perform(
                oauth
                  ? {
                      ...Object.fromEntries(params),
                      action: 'authorize',
                      scopes,
                    }
                  : { action: 'create', label, scopes },
              )
            }}
          >
            {!oauth && (
              <label>
                Assistant name
                <input
                  required
                  maxLength={60}
                  className={field}
                  placeholder="e.g. Dot"
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                />
              </label>
            )}
            <fieldset className="my-3">
              <legend className="font-semibold">Allow for 30 days</legend>
              {allowed.map((k) => (
                <label
                  key={k}
                  className="flex gap-3 items-center min-h-11 py-2"
                >
                  <input
                    type="checkbox"
                    className="w-5 h-5 shrink-0 accent-[#006747]"
                    checked={scopes.includes(k)}
                    onChange={(e) =>
                      setScopes(
                        e.target.checked
                          ? [...scopes, k]
                          : scopes.filter((v) => v !== k),
                      )
                    }
                  />
                  {permissions[k]}
                </label>
              ))}
            </fieldset>
            {scopes.some((k) => k === 'edit' || k === 'submit') && (
              <p className="mb-3 text-amber-900">
                This agent can overwrite your saved details without another
                Ferda prompt.
              </p>
            )}
            <button
              className={primary}
              disabled={busy || !scopes.length || (!oauth && !label.trim())}
            >
              {oauth ? 'Allow access' : 'Create key'}
            </button>{' '}
            {oauth && (
              <Link to="/profile" className={link}>
                Cancel
              </Link>
            )}
          </form>
        )}
      </section>
    </>
  )
}
