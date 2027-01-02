import { MyQuestionnaire } from '../components/MyQuestionnaire'
import type { QuestionnaireResponse } from '../lib/questionnaire'
import { useLayoutEffect, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { fetchTournament, fetchTournaments } from '../lib/api'
import { isHistoricalTournament } from '../lib/tournamentCompletion'
import { HomeSignIn } from '../components/HomeSignIn'
import { consumeAuthCallback, useFerdaSession } from '../lib/ferdaAuth'
import { questionnaireSeason, formatQuestionnaireWeekend, groups, months, questionnaireWeekends, questions } from '../lib/questionnaire'

export function RoadToFerda() {
  const session = useFerdaSession()
  const [signInError, setSignInError] = useState(false)

  useEffect(() => {
    const callback = new URLSearchParams(window.location.hash.slice(1))
    if (callback.has('error') || callback.has('error_code')) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search)
      setSignInError(true)
      return
    }
    consumeAuthCallback()
  }, [])

  if (session) return <MyQuestionnaire loginId={session.loginId} token={session.access_token}>
    {saved => <Questionnaire accessToken={session.access_token} saved={saved} />}
  </MyQuestionnaire>

  return <div className="min-h-screen bg-[#FDF8E8] pb-8">
    <main className="max-w-lg mx-auto p-4 space-y-4">
      <QuestionnaireHeader />
      <p className="text-sm text-gray-700">Sign in to start the 2027 questionnaire.</p>
      {signInError && <p role="alert" className="text-sm text-red-800">Sign-in didn’t complete. Please try again.</p>}
      <HomeSignIn returnPath="/road-to-ferda" />
      <Link to="/clubhouse" className="text-sm underline">Back to Clubhouse</Link>
    </main>
  </div>
}

function QuestionnaireHeader({ step }: { step?: number }) {
  return <header className="bg-[#163d32] text-white p-5 rounded-xl">
    <p className="text-xs tracking-widest text-[#c5d69b]">THE FERDA · 2027</p>
    <h1 className="font-serif text-2xl mt-2">The Road to Ferda</h1>
    <p className="text-sm mt-2">2027 player questionnaire</p>
    {step !== undefined && <div className="flex gap-1 mt-4" aria-hidden="true">
      {groups.map((group, index) => <div key={group.title} className={'h-1 flex-1 rounded ' + (index <= step ? 'bg-[#c5d69b]' : 'bg-white/20')} />)}
    </div>}
  </header>
}

function PlayerNameField({ returning, name, onChange }: {
  returning: boolean
  name: string
  onChange: (name: string) => void
}) {
  const [roster, setRoster] = useState<{ names: string[]; incomplete: boolean } | null>(null)
  const [selected, setSelected] = useState('')
  const [retry, setRetry] = useState(0)

  useEffect(() => {
    if (!returning) return
    let cancelled = false

    async function loadRoster() {
      try {
        const apiUrl = import.meta.env.VITE_API_URL as string
        const tournaments = await fetchTournaments(apiUrl)
        if (cancelled) return
        const events = await Promise.allSettled(tournaments.map(async ({ slug }) => {
          const data = await fetchTournament(apiUrl, slug)
          return isHistoricalTournament(slug, data) ? data.players : []
        }))
        const names = new Map<string, string>()
        for (const event of events) {
          if (event.status !== 'fulfilled') continue
          for (const player of event.value) {
            const name = player.name.trim()
            const key = name.toLowerCase()
            if (key && !names.has(key)) names.set(key, name)
          }
        }
        if (!cancelled) {
          setRoster({
            names: [...names.values()].sort((a, b) => a.localeCompare(b)),
            incomplete: events.some(event => event.status === 'rejected'),
          })
        }
      } catch {
        if (!cancelled) setRoster({ names: [], incomplete: true })
      }
    }

    void loadRoster()
    return () => { cancelled = true }
  }, [returning, retry])

  const query = name.trim().toLowerCase()
  const matches = returning && query && name !== selected
    ? (roster?.names ?? []).filter(candidate => candidate.toLowerCase().includes(query)).slice(0, 8)
    : []

  return <div className="space-y-2">
    <label className="block text-sm">
      Full name
      <input
        autoComplete={returning ? 'off' : 'name'}
        className="block w-full border rounded-lg p-3 mt-1 text-base"
        placeholder={returning ? 'Start typing your name' : undefined}
        maxLength={120}
        value={name}
        onChange={event => {
          setSelected('')
          onChange(event.target.value)
        }}
      />
    </label>
    {returning && roster === null && <p role="status" className="text-sm text-gray-600">Loading past participants…</p>}
    {matches.length > 0 && <ul aria-label="Matching past participants" className="divide-y rounded-lg border">
      {matches.map(candidate => <li key={candidate}>
        <button type="button" className="min-h-11 w-full px-3 py-2 text-left text-[#006747] hover:bg-green-50 focus-visible:bg-green-50" onClick={() => {
          setSelected(candidate)
          onChange(candidate)
        }}>{candidate}</button>
      </li>)}
    </ul>}
    {returning && roster?.incomplete && <p role="status" className="text-sm text-gray-600">
      Some past participants couldn’t be loaded. You can enter your full name or{' '}
      <button type="button" className="min-h-11 underline text-[#006747]" onClick={() => {
        setRoster(null)
        setRetry(attempt => attempt + 1)
      }}>try again</button>.
    </p>}
    {returning && roster && !roster.incomplete && query && name !== selected && matches.length === 0 &&
      <p role="status" className="text-sm text-gray-600">No matching participant. You can enter your full name.</p>}
  </div>
}

// Mounted only after the server verifies this token via view=mine.
function draftKey(token: string) {
  try {
    const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    const { sub } = JSON.parse(atob(payload))
    if (typeof sub === 'string' && sub) return 'ferda:questionnaire:v1:' + questionnaireSeason + ':' + sub
  } catch { /* Do not share a fallback key between accounts. */ }
  return null
}

function fingerprint(response: QuestionnaireResponse | null) {
  if (!response) return ''
  return JSON.stringify([response.playerName, questions.map(([id]) => response.answers[id]),
    response.preferredMonths, response.unavailableWeekends, response.feedback])
}

type Draft = QuestionnaireResponse & { step: number; month: number; base: string }

function readDraft(key: string | null, base: string): Draft | null {
  if (!key) return null
  try {
    const d: Draft = JSON.parse(localStorage.getItem(key) || 'null')
    if (!d || d.base !== base || typeof d.playerName !== 'string' || typeof d.feedback !== 'string'
      || !Number.isInteger(d.step) || d.step < 0 || d.step > groups.length
      || !Number.isInteger(d.month) || !months[d.month]
      || !Array.isArray(d.preferredMonths) || !d.preferredMonths.every(m => months.includes(m))
      || !Array.isArray(d.unavailableWeekends)
      || !d.unavailableWeekends.every(date => months.some((_, i) => questionnaireWeekends(i).includes(date)))
      || !d.answers || typeof d.answers !== 'object' || Array.isArray(d.answers)
      || !questions.every(([id,, ...options]) => !(id in d.answers) || options.includes(d.answers[id]))) return null
    return d
  } catch { return null }
}

function Questionnaire({ accessToken, saved }: { accessToken: string; saved: QuestionnaireResponse | null }) {
 const key = draftKey(accessToken)
 const [base, setBase] = useState(fingerprint(saved))
 const [draft] = useState(() => readDraft(key, base))
 const initial = draft ?? saved
 const [step,setStep]=useState(draft?.step ?? 0)
 const [answers,setAnswers]=useState<Record<string,string>>(initial?.answers ?? {})
 const [preferred,setPreferred]=useState<string[]>(initial?.preferredMonths ?? [])
 const [blocked,setBlocked]=useState<string[]>(initial?.unavailableWeekends ?? [])
 const [month,setMonth]=useState(draft?.month ?? 2)
 const [name,setName]=useState(initial?.playerName ?? '')
 const [feedback,setFeedback]=useState(initial?.feedback ?? '')
 const [done,setDone]=useState(false)
 const [saving, setSaving] = useState(false)
 const [saveError, setSaveError] = useState('')
 const [draftStatus, setDraftStatus] = useState('')
 useLayoutEffect(() => {
   if (done) return
   if (!key) {
     setDraftStatus('Autosave unavailable. Keep this page open until you submit.')
     return
   }
   const current: Draft = { base, step, month, playerName: name, answers,
     preferredMonths: preferred, unavailableWeekends: blocked, feedback }
   try {
     if (!step && month === 2 && (base ? fingerprint(current) === base :
       !name && !feedback && !preferred.length && !blocked.length && !Object.keys(answers).length)) {
       localStorage.removeItem(key)
       setDraftStatus('Changes autosave in this browser until you submit.')
       return
     }
     localStorage.setItem(key, JSON.stringify(current))
     setDraftStatus('Draft saved in this browser. Submit to share your answers.')
   } catch {
     setDraftStatus('Autosave unavailable. Keep this page open until you submit.')
   }
 }, [key, base, step, month, name, answers, preferred, blocked, feedback, done])
 const weekends = questionnaireWeekends(month)
 const toggle=(list:string[],v:string)=>list.includes(v)?list.filter(x=>x!==v):[...list,v]
 const group=groups[step]
 const ready=!!group&&group.questions.every(q=>!!answers[q[0]])&&(step!==0||!!name.trim())
 async function saveResponse() {
   if (saving) return
   setSaving(true)
   setSaveError('')
   try {
     const response = await fetch('/api/questionnaire', {
       method: 'POST',
       headers: { Authorization: 'Bearer ' + accessToken, 'Content-Type': 'application/json' },
       body: JSON.stringify({ playerName: name.trim(), answers, preferredMonths: preferred, unavailableWeekends: blocked, feedback }),
     })
     const body = await response.json().catch(() => null)
     if (!response.ok || body?.saved !== true) {
       throw new Error(body?.error || 'Your response could not be saved. Please try again.')
     }
     if (key) {
       try { localStorage.removeItem(key) } catch { /* Submission succeeded. */ }
     }
     setBase(fingerprint({ playerName: name.trim(), answers, preferredMonths: preferred,
       unavailableWeekends: blocked, feedback: feedback.trim() }))
     setDone(true)
   } catch (error) {
     setSaveError(error instanceof Error && error.name !== 'TypeError' ? error.message : 'Couldn’t connect. Please try again.')
   } finally {
     setSaving(false)
   }
 }
 return <div className="min-h-screen bg-[#FDF8E8] pb-8"><main className="max-w-lg mx-auto p-4 space-y-4">
 <QuestionnaireHeader step={step} />
 {!done && <p role="status" className="text-sm text-gray-700">{draftStatus}</p>}
 {done?<section className="bg-white border rounded-xl p-5 space-y-3"><h2 className="font-serif text-2xl">You're all set.</h2><p>Your response was saved. Thanks for helping shape the next Ferda.</p><Link className="block bg-[#006747] text-white rounded-lg p-3 text-center" to="/clubhouse">Visit the Clubhouse</Link><button className="underline" onClick={()=>setDone(false)}>Review answers</button></section>:<>
 <section className="bg-white border rounded-xl p-5 space-y-5"><h2 className="font-serif text-xl font-bold">{group?group.title:'Review your preferences'}</h2>
 {group?.questions.map(([key,label,...opts])=><fieldset key={key} className="space-y-2"><legend className="font-semibold mb-2">{label}</legend>{opts.map(opt=><label key={opt} className="flex items-center gap-3 border rounded-lg p-3 text-sm"><input type="radio" name={key} checked={answers[key]===opt} onChange={()=>setAnswers(a=>({...a,[key]:opt}))}/>{opt}</label>)}</fieldset>)}
 {step===0&&answers.returning&&<PlayerNameField key={answers.returning} returning={answers.returning==='Yes'} name={name} onChange={setName} />}
 {step===2&&<><p className="font-semibold">Preferred months</p><div className="grid grid-cols-3 gap-2">{months.map(m=><button key={m} aria-pressed={preferred.includes(m)} onClick={()=>setPreferred(a=>toggle(a,m))} className={'border rounded-lg p-2 text-sm '+(preferred.includes(m)?'bg-[#006747] text-white':'')}>{m}</button>)}</div><p className="font-semibold">Unavailable weekends</p><div className="flex justify-between items-center"><button disabled={month===0} onClick={()=>setMonth(m=>m-1)} className="p-2">‹</button><span>{months[month]} 2027</span><button disabled={month===6} onClick={()=>setMonth(m=>m+1)} className="p-2">›</button></div>{weekends.map(key=><button key={key} aria-pressed={blocked.includes(key)} className={'block w-full border rounded-lg p-3 text-left '+(blocked.includes(key)?'bg-red-100 text-red-900':'')} onClick={()=>setBlocked(a=>toggle(a,key))}>{formatQuestionnaireWeekend(key)}{blocked.includes(key)?' · Unavailable':''}</button>)}<p className="text-xs text-gray-600">{blocked.length} unavailable weekends selected</p></>}
 {step===3&&<label className="block text-sm">{answers.returning==='Yes'?'What would you keep or change?':'Anything we should know?'}<textarea maxLength={2000} value={feedback} onChange={e=>setFeedback(e.target.value)} className="w-full border rounded-lg p-3 mt-1"/></label>}
 {!group&&<div className="space-y-2 text-sm"><p className="font-semibold">{name}</p>{questions.map(([key,label])=><div key={key} className="border-t pt-2"><p className="text-gray-500">{label}</p><p>{answers[key]}</p></div>)}<p>Preferred months: {preferred.join(', ')||'No preference'}</p><div className="border-t pt-2">
   <p className="text-gray-500">Unavailable weekends ({blocked.length})</p>
   {blocked.length ? <ul className="list-disc pl-5">
     {[...blocked].sort().map(date => <li key={date}>{formatQuestionnaireWeekend(date)}</li>)}
   </ul> : <p>None selected</p>}
 </div>{feedback&&<p>{feedback}</p>}</div>}
 </section><div className="flex gap-2">{step>0&&<button disabled={saving} className="border rounded-lg p-3" onClick={()=>setStep(s=>s-1)}>Back</button>}<button disabled={saving || (!!group && !ready)} className="flex-1 bg-[#006747] text-white rounded-lg p-3 disabled:opacity-50" onClick={() => {
   if (group) setStep(s => s + 1)
   else void saveResponse()
 }}>{group ? 'Continue' : saving ? 'Saving…' : 'Submit response'}</button></div>
 {saveError && <p role="alert" className="text-sm text-red-800">{saveError}</p>}</>}
 <Link to="/clubhouse" className="text-sm underline">Back to Clubhouse</Link></main></div>
}
