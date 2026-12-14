import { QuickBanner } from '../components/QuickBanner'
import { readRound, recentRounds } from '../lib/quick'
import { MyQuestionnaire } from '../components/MyQuestionnaire'
import { fetchTournament, fetchTournaments, type TournamentSummary } from '../lib/api'
import { isHistoricalTournament } from '../lib/tournamentCompletion'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ProfileMenu } from '../components/ProfileMenu'
import { consumeAuthCallback, useFerdaSession } from '../lib/ferdaAuth'
import { questionnaireResultsPath, questionnaireTournament } from '../lib/questionnaire'
import { HomeSignIn } from '../components/HomeSignIn'

const milestones = ['Venue selection', 'Final field confirmation', 'Captains’ draft', 'Tournament weekend']
export function Clubhouse() {
  const round = readRound()
  const recent = recentRounds()
  const session = useFerdaSession()
  const accessToken = session?.access_token
  const [organizerToken, setOrganizerToken] = useState<string>()

  useEffect(() => { consumeAuthCallback() }, [])

  useEffect(() => {
    if (!accessToken) return
    const controller = new AbortController()
    const query = new URLSearchParams({ t: questionnaireTournament, view: 'access' })

    void fetch('/api/planning?' + query, {
      headers: { Authorization: 'Bearer ' + accessToken },
      cache: 'no-store',
      signal: controller.signal,
    }).then(response => {
      if (!controller.signal.aborted) {
        setOrganizerToken(response.status === 204 ? accessToken : undefined)
      }
    }).catch(() => {
      if (!controller.signal.aborted) setOrganizerToken(undefined)
    })

    return () => controller.abort()
  }, [accessToken])

  return <div className="min-h-screen font-sans bg-[#fbf7ee] text-[#11392c] pb-8">
    <header className="border-b border-[#ded8c9]">
      <div className="max-w-lg mx-auto flex items-center justify-between p-4">
        <span className="w-11" />
        <span className="font-sans text-3xl font-black tracking-tight text-black">FERDA</span>
        <ProfileMenu />
      </div>
    </header>
    <main className="max-w-lg mx-auto p-4 space-y-5">
      <h1 className="font-serif text-4xl font-bold">Clubhouse</h1>
      <ActiveEvents />
      <Link to="/play" className="block">
        <QuickBanner title={round && !round.finished ? 'Back to play' : 'Playing today?'} />
        <span className="block text-center bg-[#123d23] text-white rounded-lg mt-2 p-3 font-bold text-lg">
          {round && !round.finished ? 'Resume · '+round.course+' · Hole '+round.hole : '+ Start Quick Match'}
        </span>
      </Link>

      {!accessToken ? <HomeSignIn returnPath="/clubhouse" /> :
        <MyQuestionnaire token={accessToken}>{saved => <section>
          <h2 className="font-serif text-2xl font-bold mb-2">{saved ? 'Completed' : 'To-dos'}</h2>
          <div className="rounded-2xl bg-white border border-[#ded8c9] p-4">
            <p className="font-semibold text-sm text-[#94370d]">{saved ? '✓ Questionnaire submitted' : '● Pending'}</p>
            <h3 className="font-serif font-bold text-2xl mt-2">2027 Ferda Invitational</h3>
            {!saved && <p className="mt-1">Help us choose dates, location and budget.</p>}
            <Link className={saved ? 'inline-flex items-center min-h-11 font-semibold' : 'block bg-[#104533] text-white font-semibold text-center rounded-lg mt-4 p-3'} to="/road-to-ferda">
              {saved ? 'Review or edit answers →' : 'Complete questionnaire →'}
            </Link>
          </div>
        </section>}</MyQuestionnaire>}
      <div className="grid grid-cols-2 gap-3 text-center font-semibold">
        <Link className="border border-current rounded-lg py-3" to="/tournaments">Browse events</Link>
        <Link className="border border-current rounded-lg py-3" to="/new">Create event</Link>
      </div>
      {recent.length>0 && <section>
        <h2 className="font-serif font-bold text-2xl">Recent rounds</h2>
        {recent.map(item=><Link className="block border-b py-3 break-words" key={item.finished} to={'/play?results='+encodeURIComponent(item.finished!)}>
          <strong>{item.course}</strong> · {item.set} · {new Date(item.finished!).toLocaleDateString()} →
        </Link>)}
      </section>}
      {accessToken && organizerToken === accessToken && <section aria-labelledby="clubhouse-organizer">
        <h2 id="clubhouse-organizer" className="font-serif text-xl font-bold mb-3">Organizer</h2>
        <div className="grid grid-cols-2 gap-3">
          <Link to={'/t/' + questionnaireTournament + '/organizer'} className="min-h-11 bg-white rounded-xl border p-4 font-semibold text-[#006747]">
            Event planning
          </Link>
          <Link to={questionnaireResultsPath} className="min-h-11 bg-white rounded-xl border p-4 font-semibold text-[#006747]">
            Questionnaire results
          </Link>
        </div>
      </section>}
      <section className="rounded-xl border bg-white p-4"><h2 className="font-serif text-xl font-bold mb-4">The Road to the 2027 Invitational</h2><ol className="space-y-4">{milestones.map((m,i)=><li key={m} className="flex items-center gap-3 text-sm"><span className="flex items-center justify-center w-7 h-7 rounded-full border text-[#006747]">{i+1}</span>{m}</li>)}</ol></section>
      <nav aria-label="Clubhouse navigation" className="grid grid-cols-5 text-center text-sm bg-white border rounded-xl [&>a]:py-4">
        <Link to="/" aria-current="page" className="font-bold">Home</Link>
        <Link to="/play">Play</Link>
        <Link to="/tournaments">Events</Link>
        <Link to="/history">History</Link>
        <Link to="/profile">Profile</Link>
      </nav>
    </main>
  </div>
}

function ActiveEvents() {
  const [events, setEvents] = useState<(TournamentSummary & { started: boolean })[]>([])
  const [partial, setPartial] = useState(false)
  useEffect(() => {
    let cancelled = false
    const url = import.meta.env.VITE_API_URL
    if (!url) return
    async function load() {
      const list = await fetchTournaments(url)
      const entries = await Promise.allSettled(list.filter(t => t.matchCount > 0).map(async t => {
        const data = await fetchTournament(url, t.slug)
        if (isHistoricalTournament(t.slug, data)) return null
        const started = data.sessions.some(s => s.matches.some(m => Object.keys(m.scores).length > 0))
        return { ...t, started }
      }))
      if (cancelled) return
      setPartial(entries.some(e => e.status === 'rejected'))
      setEvents(entries.flatMap(e => e.status === 'fulfilled' && e.value ? [e.value] : [])
        .sort((a,b) => Number(b.started) - Number(a.started)))
    }
    void load().catch(() => { if (!cancelled) setPartial(true) })
    return () => { cancelled = true }
  }, [])

  return <>
    {events.map(event => <Link key={event.slug} to={'/t/' + event.slug}
      className="block bg-[#104533] rounded-2xl p-4 text-white break-words">
      <span className="text-sm text-[#e0fa87]">{event.started ? 'In progress' : 'Upcoming'}</span>
      <h2 className="text-2xl font-serif font-bold my-2">{event.name}</h2>
      {event.started ? 'View leaderboard →' : 'View tournament →'}
    </Link>)}
    {partial && <p role="status">Some events couldn’t load. <Link className="underline" to="/tournaments">Check events</Link></p>}
  </>
}
