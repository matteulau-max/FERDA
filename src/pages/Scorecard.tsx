import { useEffect, useState, useCallback, useRef } from 'react'
import './match-card.css'
import { useFerdaSession } from '../lib/ferdaAuth'
import { computeMatchStrokes, runningStatusByHole, holeWinnerHighlights } from '../lib/matchPlay'
import { useParams, useNavigate } from 'react-router-dom'
import { useTournament } from '../hooks/useTournament'
import { useScoreSave } from '../hooks/useScoreSave'
import { useTournamentRoute, href } from '../lib/paths'
import { StatusBanner } from '../components/StatusBanner'
import { ScoreTable } from '../components/ScoreTable'
import { HoleScoreView } from '../components/HoleScoreView'
import { HandicapInfo } from '../components/HandicapInfo'
import { MatchWormChart } from '../components/MatchWormChart'
import { calcMatchStatus, totalPoints, calcSessionTotals } from '../lib/matchPlay'
import { tournamentHighlights } from '../lib/teamPulseHighlights'
import { courseForSession, sessionRules } from '../lib/holes'
import { SCORING_LABELS } from '../lib/constants'
import type { Match, MatchScores } from '../lib/types'

const API_URL = import.meta.env.VITE_API_URL as string
export function Scorecard() {
  const { slug, matchId } = useParams()
  return <MatchScorecard key={JSON.stringify([slug, matchId])} />
}

function MatchScorecard() {
  const { matchId } = useParams<{ matchId: string }>()
  const navigate = useNavigate()
  const { slug, base } = useTournamentRoute()
  const { data, loading, refetch } = useTournament(API_URL, slug)
  const { save } = useScoreSave(API_URL, slug)
  const [showTeamPulse, setShowTeamPulse] = useState(false)
  const [scoreView, setScoreView] = useState<'hole' | 'table' | null>(() => new URLSearchParams(location.search).has('hole') ? 'hole' : null)
  const token = useFerdaSession()?.access_token
  const eventSlug = slug || data?.slug
  const [viewer, setViewer] = useState('')
  const dialogRef = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const controller = new AbortController()
    setViewer('')
    if (token) fetch(eventSlug ? '/api/register?t=' + encodeURIComponent(eventSlug) : '/api/profile', {
      headers: { Authorization: 'Bearer ' + token }, signal: controller.signal, cache: 'no-store'
    }).then(async response => {
      if (!response.ok) return
      const body = await response.json()
      if (!controller.signal.aborted) setViewer((body.registration?.full_name || body.profile?.full_name || '').trim().toLowerCase())
    }).catch(() => {})
    return () => controller.abort()
  }, [eventSlug, token])
  const [selectedHole, setSelectedHole] = useState<number | null>(() => Number(new URLSearchParams(window.location.search).get('hole')) || null)

  const prefix = 'ferda-score-v1:' + JSON.stringify([API_URL, slug ?? null, matchId]) + ':'
  const [pending, setPending] = useState<Record<string, number>>({})
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'waiting' | 'error'>('idle')
  const busy = useRef(false)
  const mounted = useRef(true)
  const session = data?.sessions.find(s => s.matches.some(m => m.id === matchId))
  const match = session?.matches.find(m => m.id === matchId)
  const localScores = mergePendingScores(match?.scores ?? {}, pending)

  const sync = useCallback(async () => {
    if (busy.current || !matchId) return
    busy.current = true
    async function drain() {
      let wrote = false
      while (mounted.current) {
        const entries = Object.keys(localStorage).filter(key => key.startsWith(prefix))
        const edits: Record<string, number> = {}
        for (const entry of entries) {
          edits[entry.slice(prefix.length)] = Number(localStorage.getItem(entry))
        }
        setPending(edits)
        if (!entries.length) {
          if (wrote) setSaveStatus('saved')
          return
        }
        if (!navigator.onLine) { setSaveStatus('waiting'); return }
        setSaveStatus('saving')
        const entry = entries[0]
        const raw = localStorage.getItem(entry)
        if (raw === null) continue
        const [hole, side, player] = JSON.parse(entry.slice(prefix.length)) as [number, 'team1' | 'team2', string]
        if (!API_URL) throw new Error('Missing score service')
        await save({ matchId: matchId!, hole, side, player, grossScore: Number(raw) })
        if (localStorage.getItem(entry) === raw) localStorage.removeItem(entry)
        wrote = true
        await refetch()
      }
    }
    try {
      if (navigator.locks) await navigator.locks.request(prefix, drain)
      else await drain()
    } catch (err) {
      if (mounted.current) setSaveStatus(err instanceof TypeError || !navigator.onLine ? 'waiting' : 'error')
    } finally {
      busy.current = false
    }
  }, [prefix, matchId, save, refetch])

  useEffect(() => {
    mounted.current = true
    void sync()
    const retry = window.setInterval(sync, 15000)
    window.addEventListener('online', sync)
    window.addEventListener('storage', sync)
    return () => {
      mounted.current = false
      window.clearInterval(retry)
      window.removeEventListener('online', sync)
      window.removeEventListener('storage', sync)
    }
  }, [sync])

  const handleScoreChange = (hole: number, side: 'team1' | 'team2', player: string, gross: number | '') => {
    if (!gross) { setSaveStatus('error'); return }
    const key = scoreKey(hole, side, player)
    try {
      localStorage.setItem(prefix + key, String(gross))
      setPending(previous => ({ ...previous, [key]: gross }))
      setSaveStatus(navigator.onLine ? 'saving' : 'waiting')
      void sync()
    } catch {
      setSaveStatus('error')
    }
  }

  const participant = [...(match?.team1Players || []), ...(match?.team2Players || [])].some(n => n.trim().toLowerCase() === viewer)
  const cardOpen = scoreView ? scoreView === 'table' : !participant
  useEffect(() => {
    const el = dialogRef.current
    if (el && cardOpen && !el.open) el.showModal()
    if (!cardOpen && el?.open) el.close()
  }, [cardOpen, loading, match?.id])
  if (loading) return <ScorecardSkeleton />

  if (!data || !match || !session) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center px-6" style={{ background: '#FDF8E8' }}>
        <p className="font-serif text-lg text-gray-600">Match not found</p>
        <button onClick={() => navigate(href(base))} className="mt-4 text-sm font-body underline" style={{ color: '#006747' }}>
          Back to leaderboard
        </button>
      </div>
    )
  }

  const rules = sessionRules(session)
  const course = courseForSession(data.courses, session)

  const status = calcMatchStatus({ ...match, scores: localScores }, rules, data.players, course)

  const matchWithLocal: Match = { ...match, scores: localScores }

  // A nine only fills one of the two tables, so skip the empty one entirely.
  const showFront = !!course?.holes.some((h) => h.number <= 9)
  const showBack = !!course?.holes.some((h) => h.number > 9)
  const holeNumbers = [...(course?.holes ?? [])].map(h => h.number).sort((a, b) => a - b)
  const activeHole = selectedHole !== null && holeNumbers.includes(selectedHole) ? selectedHole : (participant ? holeNumbers.find(n => (['team1','team2'] as const).some(side => { const names = side === 'team1' ? match.team1Players : match.team2Players; return names.slice(0, rules.format === 'Scramble' ? 1 : undefined).some(name => !localScores[n]?.[side]?.[name]) })) ?? holeNumbers[holeNumbers.length-1] : holeNumbers[0])
  const moveHole = (delta: number) => {
    const index = holeNumbers.indexOf(activeHole)
    setSelectedHole(holeNumbers[Math.max(0, Math.min(holeNumbers.length - 1, index + delta))])
  }

  const subtitle = [
    session.name,
    session.format,
    rules.holeSet !== 'All 18' ? rules.holeSet : null,
    rules.scoring !== 'Match Play' ? SCORING_LABELS[rules.scoring] : null,
    rules.useHandicap ? null : 'Gross (no handicaps)',
  ].filter(Boolean).join(' · ')

  const sides = (['team1', 'team2'] as const).map(key => ({
    key, name: data.teams[key].name, golfers: (key === 'team1' ? match.team1Players : match.team2Players).slice(0, rules.format === 'Scramble' ? 1 : undefined)
  }))
  const standings = new Map(cardOpen && course ? runningStatusByHole(matchWithLocal, rules, data.players, course).map(p => [p.hole, p.t1Up] as const) : [])
  const winners = course && cardOpen ? holeWinnerHighlights(matchWithLocal, rules, data.players, course) : {}
  const allocation = course && cardOpen ? computeMatchStrokes(matchWithLocal, rules, data.players, course) : null
  const nines = [holeNumbers.filter(n => n <= 9), holeNumbers.filter(n => n > 9)].filter(holes => holes.length)
  function totalRow(label: string, holes: number[]) {
    return <tr className="gross-subtotal"><th scope="row">{label}</th><td>{holes.reduce((sum,n)=>sum+(course?.holes.find(h=>h.number===n)?.par ?? 0),0)}</td>{sides.flatMap(side => side.golfers.map(name => {
      let gross = 0
      let par = 0
      for (const hole of course?.holes ?? []) {
        const score = localScores[hole.number]?.[side.key]?.[name]
        if (holes.includes(hole.number) && score && score > 0) {
          gross += score
          par += hole.par
        }
      }
      const diff = gross - par
      const relative = diff === 0 ? 'E' : diff > 0 ? '+' + diff : String(diff)
      return <td key={side.key+name}><strong>{gross || '–'}</strong>{gross > 0 && <small title="Gross score relative to par">{relative}</small>}</td>
    }))}<td /></tr>
  }
  return (
    <div className="ferda-immersive-page" style={{ background: '#FDF8E8' }}>
      {<header className="club-header">
        <button onClick={() => navigate(href(base))} aria-label="Return to tournament leaderboard"><strong>{data.name || 'Ferda Invitational'}</strong><small>{subtitle}</small></button>
        <button className="club-card-icon" onClick={() => setScoreView('table')} aria-label="Open full match scorecard" title="Full scorecard"><svg width="30" height="25" viewBox="0 0 30 25" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><rect x="1" y="2" width="28" height="21" rx="3"/><path d="M2 9h26M2 16h26M10 9v13m10-13v13"/></svg></button>
      </header>}
      {saveStatus !== 'idle' && (
        <div
          role="status" className="px-3 py-1.5 text-xs font-body flex items-center gap-1.5"
          style={{
            background: saveStatus === 'error' ? '#fef3f2' : '#e8f5ef',
            color: saveStatus === 'error' ? '#c41e3a' : '#006747',
            borderBottom: '1px solid',
            borderColor: saveStatus === 'error' ? '#fcd5d0' : '#c3e6d5',
          }}
        >
          {saveStatus === 'waiting' && 'Saved on this device · waiting to sync'}
          {saveStatus === 'saving' && 'Saving...'}
          {saveStatus === 'saved' && 'Saved'}
          {saveStatus === 'error' && 'Score not confirmed · check your connection and score'}
        </div>
      )}

      {course && activeHole !== undefined && <div className="club-hole-host"><HoleScoreView
        statusLine={status.isComplete && status.result ? `Match final · ${status.result.winner === 'team1' ? data.teams.team1.name : status.result.winner === 'team2' ? data.teams.team2.name : ''} ${status.result.text}` : status.holesPlayed ? `${status.t1Up ? `${status.t1Up > 0 ? data.teams.team1.name : data.teams.team2.name} leads by ${Math.abs(status.t1Up)}` : 'All square'} thru ${status.holesPlayed}` : 'Match starting'}
        eventPoints={totalPoints(data.sessions.map(s => s === session ? { ...s, matches: s.matches.map(m => m.id === match.id ? matchWithLocal : m) } : s), data.players, data.courses)}
        sessionMatches={session.matches}
        match={matchWithLocal}
        players={data.players}
        rules={rules}
        course={course}
        holeNumber={activeHole}
        onHoleChange={moveHole}
        onScoreChange={(n, side, player, gross) => { setSelectedHole(n); handleScoreChange(n, side, player, gross) }}
        team1Name={data.teams.team1.name}
        team2Name={data.teams.team2.name}
      /></div>}

      <dialog ref={dialogRef} className="match-card-sheet" aria-label="Full match scorecard" onCancel={() => setScoreView('hole')}>
        <header><div><small>{subtitle}</small><h1>Match scorecard</h1></div><button onClick={() => setScoreView('hole')}>Hole view ↓</button></header>
        <div className="match-card-scroll">
        <StatusBanner status={status} team1={data.teams.team1} team2={data.teams.team2} />
        {course ? <table className="match-card-grid"><caption>{course.name} · Individual gross scores</caption><colgroup span={2}/>{sides.map(side => <colgroup key={side.key} span={side.golfers.length}/>)}<colgroup span={1}/><thead><tr><th scope="col" rowSpan={2}>Hole</th><th scope="col" rowSpan={2}>Par</th>{sides.map(side => <th key={side.key} scope="colgroup" data-team={side.key} colSpan={side.golfers.length}>{side.name}</th>)}<th scope="col" rowSpan={2}>Lead</th></tr><tr>{sides.flatMap(side => side.golfers.map(name => <th scope="col" key={side.key+name} title={name}>{rules.format === 'Scramble' ? 'Team' : name.split(' ')[0]}</th>))}</tr></thead>
        {nines.map(holes => <tbody key={holes[0]}>{holes.map(n => {
          const lead = standings.get(n)
          const par = course.holes.find(h => h.number === n)?.par
          return <tr key={n}><th scope="row"><button aria-label={'Open hole '+n} onClick={() => {setSelectedHole(n); setScoreView('hole')}}>{n}</button></th><td className="card-par">{par ?? "–"}</td>{sides.flatMap(side => side.golfers.map(name => {
            const gross = localScores[n]?.[side.key]?.[name] || 0
            const diff = gross && par ? gross - par : 0
            const strokes = rules.format === 'Scramble'
              ? (side.key === 'team1' ? allocation?.t1TeamStrokesPerHole : allocation?.t2TeamStrokesPerHole)?.[n] ?? 0
              : (side.key === 'team1' ? allocation?.t1PlayerStrokes : allocation?.t2PlayerStrokes)?.[name]?.[n] ?? 0
            return <td key={side.key+name}><span className="gross-mark" data-team={side.key} data-shape={diff < 0 ? 'circle' : diff > 0 ? 'box' : undefined} data-double={Math.abs(diff) >= 2} data-won={winners[n]?.side === side.key && winners[n]?.players.includes(name)} aria-label={`${name}, hole ${n}, par ${par}, ${gross || 'unscored'}, ${strokes} handicap strokes`}>
              {gross || '–'}{strokes > 0 && <sup aria-hidden="true">{'•'.repeat(strokes)}</sup>}
            </span></td>
          }))}<td className="card-lead" aria-label={lead ? (lead>0?sides[0].name:sides[1].name)+' leads by '+Math.abs(lead) : undefined} data-team={lead === undefined || lead === 0 ? undefined : lead > 0 ? "team1" : "team2"}>{lead === undefined ? '–' : lead === 0 ? (rules.scoring === 'Match Play' ? 'AS' : 'Tied') : Math.abs(lead)+(rules.scoring === 'Match Play' ? ' UP' : ' ahead')}</td></tr>
        })}{totalRow(holes[0] <= 9 ? 'Front' : 'Back', holes)}</tbody>)}<tfoot>{totalRow('Total', holeNumbers)}</tfoot></table> : <p>Course scorecard unavailable.</p>}
        <p className="card-legend">Highlighted: hole-winning score · Gross strokes</p><details><summary>Scoring details &amp; adjustments</summary><p className="card-legend">Circle: under par · Box: over par · Double: 2+ strokes from par · Dots: handicap strokes</p>
        <TeamPulse data={data} expanded={showTeamPulse} onToggle={() => setShowTeamPulse(v => !v)} />
      {cardOpen && course && (
        <div className="px-0 py-3 flex flex-col gap-4">
          {showFront && (
            <div className="bg-white rounded-xl mx-3 overflow-hidden shadow-sm" style={{ border: '1px solid #e8e5d8' }}>
              <ScoreTable
                match={matchWithLocal}
                rules={rules}
                players={data.players}
                course={course}
                side="front"
                localScores={localScores}
                onScoreChange={handleScoreChange}
              />
            </div>
          )}
          {showBack && (
            <div className="bg-white rounded-xl mx-3 overflow-hidden shadow-sm" style={{ border: '1px solid #e8e5d8' }}>
              <ScoreTable
                match={matchWithLocal}
                rules={rules}
                players={data.players}
                course={course}
                side="back"
                localScores={localScores}
                onScoreChange={handleScoreChange}
              />
            </div>
          )}
        </div>
      )}

      {/* Worm chart — only shown once at least 1 hole is scored */}
      {cardOpen && status.holesPlayed > 0 && course && (
        <div className="mx-3 mb-1">
          <MatchWormChart
            match={matchWithLocal}
            rules={rules}
            players={data.players}
            course={course}
            team1={data.teams.team1}
            team2={data.teams.team2}
          />
        </div>
      )}

      {cardOpen && course && (
        <div className="mx-3">
          <HandicapInfo match={match} rules={rules} players={data.players} course={course} />
        </div>
      )}

      {cardOpen && <footer className="text-center text-[10px] font-body text-gray-400 py-1">
        Scores sync when connected · Refreshes every 15s
      </footer>}
      </details></div></dialog>
    </div>
  )
}

/** A stable key for one golfer's score on one hole. */
function scoreKey(hole: number, side: string, player: string): string {
  return JSON.stringify([hole, side, player])
}

/** Server scores win except while an optimistic edit has not yet appeared on the server. */
function mergePendingScores(server: MatchScores, pending: Record<string, number>): MatchScores {
  const result: MatchScores = structuredClone(server)
  for (const [key, value] of Object.entries(pending)) {
    const [hole, side, player] = JSON.parse(key) as [number, 'team1' | 'team2', string]
    if (!result[hole]) result[hole] = { team1: {}, team2: {} }
    result[hole][side][player] = value
  }
  return result
}

function TeamPulse({ data, expanded, onToggle }: {
  data: import('../lib/types').TournamentData
  expanded: boolean
  onToggle: () => void
}) {
  const locked = totalPoints(data.sessions, data.players, data.courses)
  let projected1 = locked.team1, projected2 = locked.team2, live = 0
  const matches: { id: string; label: string; status: string }[] = []
  for (const session of data.sessions) {
    const rules = sessionRules(session)
    const course = courseForSession(data.courses, session)
    if (!course) continue
    if (rules.scoring === 'Total Stroke Play') {
      const totals = calcSessionTotals(session, data.players, data.courses)
      if (!totals.isComplete) {
        projected1 += totals.points.team1
        projected2 += totals.points.team2
      }
    }
    for (const match of session.matches) {
      const status = calcMatchStatus(match, rules, data.players, course)
      if (!status.isComplete && status.holesPlayed > 0) {
        live++
        if (rules.scoring !== 'Total Stroke Play') {
          if (status.t1Up > 0) projected1 += 1
          else if (status.t1Up < 0) projected2 += 1
          else { projected1 += 0.5; projected2 += 0.5 }
        }
        const lead = status.t1Up === 0 ? 'All square'
          : `${status.t1Up > 0 ? data.teams.team1.name : data.teams.team2.name} ${Math.abs(status.t1Up)} ${rules.scoring === 'Match Play' ? 'UP' : 'strokes ahead'}`
        matches.push({
          id: match.id,
          label: `${match.team1Players.join(' / ')} vs ${match.team2Players.join(' / ')}`,
          status: `${lead} · thru ${status.holesPlayed}`,
        })
      }
    }
  }
  const fmt = (n: number) => Number.isInteger(n) ? String(n) : n.toFixed(1)
  const team1 = data.teams.team1.name
  const team2 = data.teams.team2.name
  const highlights = tournamentHighlights(data)
  return (
    <section className="overflow-hidden border-b border-emerald-900/20 bg-white" aria-label="Team Pulse">
      <button type="button" onClick={onToggle} aria-expanded={expanded}
        className="w-full bg-[#063d2c] px-3 py-1.5 text-left text-white">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="min-w-0 truncate">{team1} <b className="tabular-nums text-base">{fmt(projected1)}</b></span>
          <span className="shrink-0 text-[9px] uppercase tracking-wide text-emerald-100">Projected · {expanded ? '▲' : '▼'}</span>
          <span className="min-w-0 truncate text-right"><b className="tabular-nums text-base">{fmt(projected2)}</b> {team2}</span>
        </div>
        {expanded && <p className="text-center text-[10px] text-emerald-100">Secured {fmt(locked.team1)} – {fmt(locked.team2)} · {live} live {live === 1 ? 'match' : 'matches'}</p>}
      </button>
      {expanded && <div className="space-y-3 px-4 py-3 font-body text-sm">
        <div className="rounded-xl bg-amber-50 px-3 py-2 text-amber-950" role="status">
          <p className="text-xs font-bold uppercase tracking-wide">Tournament highlights</p>
          {highlights.length > 0 ? <ul className="mt-2 space-y-2">
            {highlights.map(event => <li key={event.id} className="text-xs">{event.text}</li>)}
          </ul> : <p className="mt-1 text-xs">No notable match swings yet. Highlights appear as holes are scored.</p>}
        </div>
        <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Live match tracker</p>
        {matches.map(m => <div key={m.id} className="flex items-start justify-between gap-3 border-b border-gray-100 pb-2">
          <span className="min-w-0 text-xs text-gray-600">{m.label}</span>
          <span className="shrink-0 text-right text-xs font-bold text-emerald-900">{m.status}</span>
        </div>)}
        {live === 0 && <p className="text-xs text-gray-500">No matches currently underway.</p>}
        <p className="text-[11px] text-gray-500">Secured points reflect completed results. Projections include current live leaders and may change.</p>
      </div>}
    </section>
  )
}

function ScorecardSkeleton() {
  return (
    <div className="min-h-screen" style={{ background: '#FDF8E8' }}>
      <div className="h-14 animate-pulse" style={{ background: '#006747' }} />
      <div className="h-10 animate-pulse" style={{ background: '#e8f5ef' }} />
      <div className="mx-3 mt-3 h-64 rounded-xl animate-pulse" style={{ background: '#f0ece0' }} />
      <div className="mx-3 mt-3 h-64 rounded-xl animate-pulse" style={{ background: '#f0ece0' }} />
    </div>
  )
}
