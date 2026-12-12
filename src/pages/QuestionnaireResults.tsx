import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { QuestionnaireTripFit } from '../components/QuestionnaireTripFit'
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

type Count = [label: string, count: number]

const planningTopics = [
  { key: 'location', title: 'Location' },
  { key: 'months', title: 'Preferred months' },
  { key: 'cost', title: 'Cost preference' },
  { key: 'golf', title: 'Golf volume' },
]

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

  const total = responses.length
  const monthCounts: Count[] = months.map(month => [
    month, responses.filter(response => response.preferredMonths.includes(month)).length,
  ])
  const preferenceCounts = questions.map(([key, title, ...options]) => ({
    key,
    title,
    values: options.map((option): Count => [option, responses.filter(response => response.answers[key] === option).length]),
  }))
  const weekendCounts: Count[] = [...unavailable]
    .sort(([firstDate, firstCount], [secondDate, secondCount]) => secondCount - firstCount || firstDate.localeCompare(secondDate))
    .map(([date, count]) => [formatQuestionnaireWeekend(date), count])

  return <>
    <QuestionnaireTripFit responses={responses} />
    <section className="rounded-xl border bg-white p-5 space-y-4" aria-labelledby="planning-summary">
      <div>
        <h2 id="planning-summary" className="font-serif text-xl">Planning at a glance</h2>
        <p className="mt-1 text-sm text-gray-600">{total} {total === 1 ? 'response' : 'responses'} so far</p>
      </div>
      <dl className="grid gap-3 sm:grid-cols-2">
        {planningTopics.map(({ key, title }) => {
          const values = key === 'months' ? monthCounts : preferenceCounts.find(item => item.key === key)?.values ?? []
          return <LeadingChoices key={key} title={title} values={values} total={total} />
        })}
      </dl>
    </section>
    <section className="space-y-3" aria-labelledby="availability-breakdown">
      <h2 id="availability-breakdown" className="font-serif text-xl">Availability breakdown</h2>
      <p className="text-sm text-gray-600">Players can select multiple dates. A weekend with no reported conflicts may still need confirmation.</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <Totals title="Preferred months" values={monthCounts} total={total} />
        <Totals title="Reported weekend conflicts" values={weekendCounts} total={total} />
      </div>
    </section>
    <section className="space-y-3">
      <h2 className="font-serif text-xl">Preference breakdown</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        {preferenceCounts.map(({ key, title, values }) => <Totals key={key} title={title} values={values} total={total} />)}
      </div>
    </section>
    <section className="rounded-xl border bg-white p-5 space-y-3">
      <h2 className="font-serif text-xl">Individual responses ({total})</h2>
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
  </>
}

function LeadingChoices({ title, values, total }: { title: string; values: Count[]; total: number }) {
  const largest = Math.max(0, ...values.map(([, count]) => count))
  const leaders = values.filter(([, count]) => count === largest).map(([label]) => label)
  return <div className="rounded-lg bg-[#F5F5EC] p-4">
    <dt className="text-sm font-semibold text-[#163d32]">{title}</dt>
    {largest > 0 ? <dd className="mt-1">
      <p className="font-medium">{leaders.join(' · ')}</p>
      <p className="mt-1 text-sm text-gray-700">
        {largest} of {total}{leaders.length > 1 ? ' each · tied' : ' responses'}
      </p>
    </dd> : <dd className="mt-1 text-sm text-gray-600">None selected.</dd>}
  </div>
}

function Totals({ title, values, total }: { title: string; values: Count[]; total: number }) {
  return <section className="rounded-xl border bg-white p-4 space-y-3">
    <h3 className="font-semibold">{title}</h3>
    {values.length ? <dl className="space-y-3 text-sm">
      {values.map(([label, count]) => <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3" key={label}>
        <dt>{label}</dt>
        <dd className="tabular-nums">{count} of {total}</dd>
        <dd className="col-span-2 mt-1 h-2 overflow-hidden rounded-full bg-[#E8EEDF]" aria-hidden="true">
          <div className="h-full rounded-full bg-[#006747]" style={{ width: `${count / total * 100}%` }} />
        </dd>
      </div>)}
    </dl> : <p className="text-sm text-gray-600">None reported.</p>}
  </section>
}
