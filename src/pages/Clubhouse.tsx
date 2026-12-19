import { MemberSearch } from '../components/MemberSearch'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { FerdaHeader } from '../components/FerdaHeader'
import { MyQuestionnaire } from '../components/MyQuestionnaire'
import { readRound, recentRounds } from '../lib/quick'
import { fetchTournament, fetchTournaments } from '../lib/api'
import { isHistoricalTournament } from '../lib/tournamentCompletion'
import { consumeAuthCallback, useFerdaSession } from '../lib/ferdaAuth'
import { questionnaireResultsPath, questionnaireTournament } from '../lib/questionnaire'

type EventCard = { slug: string; name: string; phase: 'Planning' | 'Upcoming' | 'In progress' | 'Final' }
const invitational: EventCard = {
  slug: questionnaireTournament,
  name: '2027 Ferda Invitational',
  phase: 'Planning',
}
const card = 'relative rounded-2xl border border-[#c6bdab] bg-[#fffbf3] p-4'
const primary =
  'inline-flex items-center justify-center min-h-11 rounded-lg bg-[#123d23] px-3 py-2 text-center font-semibold text-white'

function useEvents() {
  const [events, setEvents] = useState<EventCard[]>([])
  const [partial, setPartial] = useState(false)
  useEffect(() => {
    let cancelled = false
    const url = import.meta.env.VITE_API_URL
    if (!url) return
    async function load() {
      const list = await fetchTournaments(url)
      const entries = await Promise.allSettled(
        list.map(async ({ name, slug, matchCount }): Promise<EventCard> => {
          if (slug === 'ferda-invitational-2026') return { name, slug, phase: 'Final' }
          if (!matchCount) return { name, slug, phase: 'Planning' }
          const data = await fetchTournament(url, slug)
          if (isHistoricalTournament(slug, data)) return { name, slug, phase: 'Final' }
          const started = data.sessions.some((s) => s.matches.some((m) => Object.keys(m.scores).length > 0))
          return { name, slug, phase: started ? 'In progress' : 'Upcoming' }
        }),
      )
      if (cancelled) return
      setPartial(entries.some((e) => e.status === 'rejected'))
      setEvents(entries.flatMap((e) => (e.status === 'fulfilled' ? [e.value] : [])))
    }
    void load().catch(() => {
      if (!cancelled) setPartial(true)
    })
    return () => {
      cancelled = true
    }
  }, [])
  return { events, partial }
}

function OwnerSettings({ slug, token }: { slug: string; token: string }) {
  const [allowed, setAllowed] = useState(false)
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const controller = new AbortController()
    const query = new URLSearchParams({ t: slug, view: 'access' })
    void fetch('/api/planning?' + query, {
      headers: { Authorization: 'Bearer ' + token },
      cache: 'no-store',
      signal: controller.signal,
    })
      .then((response) => {
        if (!controller.signal.aborted) setAllowed(response.status === 204)
      })
      .catch(() => {})
    return () => controller.abort()
  }, [slug, token])
  useEffect(() => {
    if (!open) return
    function dismiss(e: Event) {
      if (!root.current?.contains(e.target as Node)) setOpen(false)
    }
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setOpen(false)
        button.current?.focus()
      }
    }
    document.addEventListener('pointerdown', dismiss)
    document.addEventListener('focusin', dismiss)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', dismiss)
      document.removeEventListener('focusin', dismiss)
      document.removeEventListener('keydown', escape)
    }
  }, [open])
  if (!allowed) return null
  return (
    <div className="relative shrink-0" ref={root}>
      <button
        type="button"
        aria-label="Owner settings"
        aria-expanded={open}
        ref={button}
        onClick={() => setOpen(!open)}
        className="grid h-11 w-11 place-items-center rounded-lg border border-[#68785f] bg-[#fffbf3] text-[#123d23]"
      >
        <svg
          aria-hidden="true"
          width="24"
          height="24"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinejoin="round"
        >
          <path
            d="M10 2h4l.6 2.5 2 .9 2.2-1.3 2.9 2.9-1.3 2.3.8 1.8L23 11.5v3l-2.5.6-.9 1.9 1.3 2-2.9 2.8-2.2-1.4-1.6.7L14 23h-4l-.6-2.4-2-.9-2.2 1.2-2.9-2.8 1.3-2.3-.8-1.8L1 13.5v-3L3.5 10l.9-2-1.3-2L6 3.2l2.2 1.4 1.3-.5Z"
            transform="translate(1 1) scale(.91)"
          />
          <circle cx="12" cy="12" r="3.5" />
        </svg>
      </button>
      {open && (
        <nav
          aria-label="Event management"
          className="absolute z-20 top-full mt-2 right-0 w-[min(15rem,75vw)] rounded-xl bg-white text-[#123d23] border shadow-xl text-sm px-4 [&>a]:flex [&>a]:items-center [&>a]:min-h-11 [&>a]:border-t"
        >
          <h4 className="font-serif font-bold py-3 text-lg">Owner settings</h4>
          <Link to={'/t/' + slug + '/organizer'}>Event planning</Link>
          {slug === questionnaireTournament && (
            <Link to={questionnaireResultsPath}>Questionnaire results</Link>
          )}
          <Link to={'/t/' + slug + '/setup?section=players'}>Manage players</Link>
        </nav>
      )}
    </div>
  )
}

function Timeline({ saved, guest = false }: { saved: boolean; guest?: boolean }) {
  return (
    <ol className="mt-5 ml-2 text-[15px]">
      <li className="relative border-l border-[#9fa990] pl-5 pb-4">
        <span
          aria-hidden="true"
          className={
            'absolute top-0.5 -left-2.5 h-5 w-5 grid place-items-center rounded-full font-bold text-white ' +
            (saved ? 'bg-[#15532d]' : 'bg-[#c65012]')
          }
        >
          {saved ? '✓' : ''}
        </span>
        <div className="flex flex-wrap items-center gap-x-2">
          <strong>Player questionnaire</strong>
          {!guest && (
            <span className={saved ? 'text-[#15532d]' : 'text-[#a13c0c]'}>
              {saved ? 'Submitted' : 'Pending'}
            </span>
          )}
        </div>
        <Link
          to="/road-to-ferda"
          className={
            saved ? 'inline-flex items-center min-h-11 font-semibold underline' : primary + ' w-full mt-3'
          }
        >
          {saved
            ? 'Review or edit answers →'
            : guest
              ? 'Sign in for questionnaire →'
              : 'Complete questionnaire →'}
        </Link>
      </li>
      {['Venue selection', 'Captains’ draft', 'Tournament weekend'].map((title, i) => (
        <li
          key={title}
          className={'relative pl-5 border-l ' + (i === 2 ? 'border-transparent' : 'pb-4 border-[#9fa990]')}
        >
          <span
            aria-hidden="true"
            className={
              'absolute top-1 -left-2 h-4 w-4 rounded-full border-2 border-[#627655] ' +
              (saved && i === 0 ? 'bg-[#c65012] border-[#c65012]' : 'bg-[#fffbf3]')
            }
          />
          {title}
          {saved && i === 0 && <span className="ml-2 text-[#a13c0c] font-semibold">Up next</span>}
        </li>
      ))}
    </ol>
  )
}

function Event({ event, token }: { event: EventCard; token?: string }) {
  const { slug, phase, name } = event
  const live = phase === 'In progress'
  const planning = slug === questionnaireTournament && !live
  return (
    <article className={live ? 'rounded-2xl p-4 bg-[#104533] text-white' : card}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p
            className={
              'text-xs tracking-wider font-bold uppercase ' + (live ? 'text-[#e0fa87]' : 'text-[#a13c0c]')
            }
          >
            {phase}
          </p>
          <h3 className="font-serif font-bold text-2xl break-words">{planning ? invitational.name : name}</h3>
        </div>
        {token && <OwnerSettings key={slug + token} slug={slug} token={token} />}
      </div>
      {planning &&
        (token ? (
          <MyQuestionnaire token={token}>{(saved) => <Timeline saved={!!saved} />}</MyQuestionnaire>
        ) : (
          <Timeline saved={false} guest />
        ))}
      {(!planning || phase === 'Upcoming') && (
        <Link className="inline-flex items-center min-h-11 font-semibold underline" to={'/t/' + slug}>
          {live ? 'Scores and leaderboard →' : 'View tournament →'}
        </Link>
      )}
    </article>
  )
}

const tabs = [
  ['Home', '/', 'M3 10 12 3l9 7v11h-6v-7H9v7H3Z'],
  ['Play', '/play', 'M6 3v18l14-9Z'],
  ['Events', '/tournaments', 'M3 5h18v16H3ZM3 10h18M8 3v4m8-4v4'],
  ['History', '/history', 'M3 4v6h6M3 10a9 9 0 1 1 1 7M12 7v5l4 2'],
  ['Profile', '/profile', 'M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21a8 7 0 0 1 16 0'],
]

export function Clubhouse() {
  const round = readRound()
  const recent = recentRounds()
  const token = useFerdaSession()?.access_token
  useEffect(() => {
    consumeAuthCallback()
  }, [])
  const { events, partial } = useEvents()
  const live = events.filter((e) => e.phase === 'In progress')
  const upcoming = events.filter((e) => e.phase === 'Planning' || e.phase === 'Upcoming')
  if (!events.some((e) => e.slug === questionnaireTournament)) upcoming.unshift(invitational)
  return (
    <div className="min-h-screen flex flex-col font-sans bg-[#fbf7ee] text-[#11392c]">
      <FerdaHeader home account />
      <main className="w-full flex-1 max-w-lg mx-auto px-4 pt-3 pb-6 space-y-4">
        <h1 className="font-serif text-4xl font-bold">Clubhouse</h1>
        {live.map((e) => (
          <Event key={e.slug} event={e} token={token} />
        ))}
        <Link to="/play" className="relative isolate block rounded-2xl bg-[#f7e7cd]">
          <img
            src="/fairway.svg"
            alt=""
            className="absolute bottom-0 w-full h-14 object-cover rounded-b-2xl -z-10"
          />
          <img
            src="/buddies.webp"
            alt=""
            className="absolute bottom-0 right-0 w-[49%] h-[107%] object-contain object-bottom"
          />
          <div className="relative p-3 sm:p-4 w-[57%]">
            <h2 className="font-serif font-bold text-[clamp(1.65rem,7vw,2.1rem)] leading-none mb-3">
              {round ? 'Back to play' : 'Playing today?'}
            </h2>
            <span className={primary + ' text-sm'}>
              {round ? 'Resume · Hole ' + round.hole : '+ Quick Match'}
            </span>
          </div>
        </Link>
        {upcoming.length > 0 && <h2 className="text-2xl font-bold font-serif">Upcoming events</h2>}
        {upcoming.map((e) => (
          <Event key={e.slug} event={e} token={token} />
        ))}
        {partial && (
          <p role="status">
            Some events couldn’t load.{' '}
            <Link className="underline" to="/tournaments">
              Check events
            </Link>
          </p>
        )}
        {recent.length > 0 && (
          <section>
            <h2 className="font-serif font-bold text-2xl">Recent rounds</h2>
            {recent.map((item) => (
              <Link
                className="block border-b py-3 break-words"
                key={item.finished}
                to={'/play?results=' + encodeURIComponent(item.finished!)}
              >
                <strong>{item.course}</strong> · {item.set} · {new Date(item.finished!).toLocaleDateString()}{' '}
                →
              </Link>
            ))}
          </section>
        )}
        {token && <MemberSearch token={token} />}
        <Link to="/new" className="inline-flex items-center min-h-11 text-sm font-semibold">
          + Create event
        </Link>
      </main>
      <nav
        aria-label="Clubhouse navigation"
        className="sticky bottom-0 z-10 grid grid-cols-5 border-t bg-[#fffbf3] text-center text-xs font-semibold pb-[env(safe-area-inset-bottom)]"
      >
        {tabs.map(([label, to, path]) => (
          <Link
            key={label}
            to={to}
            aria-current={label === 'Home' ? 'page' : undefined}
            className="flex flex-col gap-1 items-center py-2"
          >
            <svg
              aria-hidden="true"
              width="21"
              height="21"
              viewBox="0 0 24 24"
              fill={label === 'Home' ? 'currentColor' : 'none'}
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinejoin="round"
              strokeLinecap="round"
            >
              <path d={path} />
            </svg>
            <span className={label === 'Home' ? 'border-b-2 border-[#c65012] pb-1' : ''}>{label}</span>
          </Link>
        ))}
      </nav>
    </div>
  )
}
