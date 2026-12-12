import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useFerdaSession } from '../lib/ferdaAuth'
import {
  formatQuestionnaireWeekend, months, questionnaireTournament, questions, type QuestionnaireResult,
} from '../lib/questionnaire'

export function QuestionnaireResults() {
  const session = useFerdaSession()
  const organizerPath = '/t/' + questionnaireTournament + '/organizer'

  return <main className="min-h-screen bg-[#FDF8E8] px-4 py-6">
    <div className="mx-auto max-w-4xl space-y-5">
      <header className="rounded-xl bg-[#163d32] p-5 text-white">
        <Link to={organizerPath} className="text-sm underline">Back to event planning</Link>
        <h1 className="mt-2 font-serif text-2xl">2027 questionnaire results</h1>
      </header>
      {session
        ? <Results key={session.access_token} accessToken={session.access_token} />
        : <section className="rounded-xl border bg-white p-5 space-y-3">
          <p>Sign in with your organizer account to view results.</p>
          <Link to={organizerPath} className="underline text-[#006747]">Go to organizer sign-in</Link>
        </section>}
    </div>
  </main>
}

function Results({ accessToken }: { accessToken: string }) {
  const [responses, setResponses] = useState<QuestionnaireResult[] | null>(null)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()

    async function load() {
      try {
        const response = await fetch('/api/questionnaire', {
          headers: { Authorization: 'Bearer ' + accessToken },
          cache: 'no-store',
          signal: controller.signal,
        })
        const data = await response.json().catch(() => null)
        if (!response.ok || !Array.isArray(data?.responses)) {
          throw new Error(data?.error || 'Unable to load questionnaire results.')
        }
        if (!controller.signal.aborted) setResponses(data.responses)
      } catch (error) {
        if (!controller.signal.aborted) {
          setError(error instanceof Error && error.name !== 'TypeError' ? error.message : 'Unable to load questionnaire results.')
        }
      }
    }

    void load()
    return () => controller.abort()
  }, [accessToken, attempt])

  if (error) return <section className="rounded-xl border bg-white p-5 space-y-3">
    <p role="alert" className="text-red-800">{error}</p>
    <button type="button" className="min-h-11 underline text-[#006747]" onClick={() => {
      setError('')
      setAttempt(value => value + 1)
    }}>Try again</button>
  </section>
  if (!responses) return <p role="status">Loading results…</p>
  if (responses.length === 0) return <p className="rounded-xl border bg-white p-5">No responses yet.</p>

  const unavailable = new Map<string, number>()
  for (const { unavailableWeekends } of responses) {
    for (const weekend of unavailableWeekends) {
      unavailable.set(weekend, (unavailable.get(weekend) ?? 0) + 1)
    }
  }

  return <>
    <section className="rounded-xl border bg-white p-5 space-y-3">
      <h2 className="font-serif text-xl">Responses ({responses.length})</h2>
      <ul className="divide-y">
        {responses.map((response, index) => <li key={index}>
          <details className="py-2">
            <summary className="cursor-pointer py-2 font-medium text-[#006747]">{response.playerName}</summary>
            <dl className="grid gap-2 py-2 text-sm sm:grid-cols-2">
              {questions.map(([key, label]) => <div key={key}>
                <dt className="text-gray-600">{label}</dt>
                <dd>{response.answers[key] || 'No answer'}</dd>
              </div>)}
              <div><dt className="text-gray-600">Preferred months</dt><dd>{response.preferredMonths.join(', ') || 'No preference'}</dd></div>
              <div><dt className="text-gray-600">Unavailable weekends</dt><dd>{response.unavailableWeekends.map(formatQuestionnaireWeekend).join(', ') || 'None selected'}</dd></div>
              {response.feedback && <div className="sm:col-span-2">
                <dt className="text-gray-600">Feedback</dt>
                <dd className="whitespace-pre-wrap break-words">{response.feedback}</dd>
              </div>}
            </dl>
          </details>
        </li>)}
      </ul>
    </section>
    <section className="grid gap-4 sm:grid-cols-2" aria-label="Availability summary">
      <Totals title="Preferred months" values={months.map(month => [month, responses.filter(response => response.preferredMonths.includes(month)).length])} />
      <Totals title="Unavailable weekends" values={[...unavailable].sort(([first], [second]) => first.localeCompare(second)).map(([date, count]) => [formatQuestionnaireWeekend(date), count])} />
    </section>
    <section className="space-y-3">
      <h2 className="font-serif text-xl">Preference totals</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        {questions.map(([key, label, ...options]) => <Totals
          key={key}
          title={label}
          values={options.map(option => [option, responses.filter(response => response.answers[key] === option).length])}
        />)}
      </div>
    </section>
  </>
}

function Totals({ title, values }: { title: string; values: [string, number][] }) {
  return <section className="rounded-xl border bg-white p-4 space-y-2">
    <h3 className="font-semibold">{title}</h3>
    {values.length ? <dl className="divide-y text-sm">
      {values.map(([label, count]) => <div className="flex justify-between gap-4 py-2" key={label}>
        <dt>{label}</dt><dd className="tabular-nums">{count}</dd>
      </div>)}
    </dl> : <p className="text-sm text-gray-600">None reported.</p>}
  </section>
}
