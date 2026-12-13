import { MatchLeadPill } from '../components/MatchLeadPill'
import { useState } from 'react'
import { ResumeMatch } from '../components/ResumeMatch'
import { calcMatchStatus, calcSessionTotals, totalPoints } from '../lib/matchPlay'
import { Link } from 'react-router-dom'
import { useTournament } from '../hooks/useTournament'
import { useTournamentRoute } from '../lib/paths'
import { courseForSession, sessionRules } from '../lib/holes'
import { PlayerLeaderboard } from '../components/PlayerLeaderboard'
import { TabNav } from '../components/TabNav'
import { OverflowMenu } from '../components/OverflowMenu'

const API_URL = import.meta.env.VITE_API_URL as string

export function Leaderboard() {
  const { slug, base } = useTournamentRoute()
  const { data, loading, error } = useTournament(API_URL, slug)

  const [selected, setSelected] = useState('')
  if (loading) return <LoadingSkeleton />

  if (error || !data) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen px-6 text-center" style={{ background: '#FDF8E8' }}>
        {/* Header even in error state */}
        <div
          className="fixed top-0 left-0 right-0 text-white text-center"
          style={{ background: 'linear-gradient(135deg, #004d34 0%, #006747 100%)' }}
        >
          <div className="relative py-4">
            <div className="absolute right-2 top-3">
              <OverflowMenu />
            </div>
            <p className="text-xs uppercase tracking-widest font-body" style={{ color: '#FFF200', opacity: 0.85 }}>
              A Tradition Unlike Any Other
            </p>
            <h1 className="font-serif italic text-xl font-bold px-10" style={{ color: '#FFF200' }}>
              Ferda Invitational
            </h1>
          </div>
          <TabNav />
        </div>
        <div className="mt-24">
          <p className="font-serif text-lg text-gray-600 mb-2">Unable to load tournament</p>
          {!API_URL && (
            <p className="text-sm text-gray-400 font-body">
              Set <code className="bg-gray-100 px-1 rounded">VITE_API_URL</code> in <code className="bg-gray-100 px-1 rounded">.env</code> to connect your tournament backend.
            </p>
          )}
          {error && <p className="text-xs text-red-400 font-body mt-1">{error}</p>}
          <Link to="/tournaments" className="inline-block mt-4 font-body text-sm underline" style={{ color: '#006747' }}>
            See all tournaments
          </Link>
        </div>
      </div>
    )
  }

  const { teams, players, courses, sessions } = data
  const cumulative = {team1: 0, team2: 0}
  const rounds = [...sessions].sort((a,b) => a.sortOrder-b.sortOrder).map(session => {
    const rules = sessionRules(session)
    const course = courseForSession(courses,session)
    const rows = session.matches.map(match => ({ match, status: calcMatchStatus(match,rules,players,course) }))
    const finished = rows.length > 0 && rows.every(row => row.status.isComplete)
    const started = rows.some(row => row.status.holesPlayed > 0)
    const points = totalPoints([session], players, courses)
    cumulative.team1 += points.team1
    cumulative.team2 += points.team2
    return { session, rules, rows, finished, started, points, cup: {...cumulative} }
  })
  const current = rounds.find(r => !r.finished)
  const round = rounds.find(r => r.session.name === selected) ?? current ?? rounds[rounds.length - 1]
  const won = totalPoints(sessions,players,courses)
  const projected = {...won}
  for (const r of rounds) {
    if (r.rules.scoring === 'Total Stroke Play') {
      const t = calcSessionTotals(r.session,players,courses)
      if (!t.isComplete) { projected.team1 += t.points.team1; projected.team2 += t.points.team2 }
    } else for (const {status} of r.rows) {
      if (!status.isComplete && status.holesPlayed) {
        projected.team1 += status.t1Up > 0 ? 1 : status.t1Up === 0 ? .5 : 0
        projected.team2 += status.t1Up < 0 ? 1 : status.t1Up === 0 ? .5 : 0
      }
    }
  }
  const fmt = (n:number) => n % 1 === .5 ? (Math.floor(n) || '')+'½' : String(n)
  const available = rounds.reduce((sum,r) => sum+r.rows.length,0)
  const fixedPoints = available > 0 && rounds.every(r => r.rules.scoring !== 'Total Stroke Play')
  const threshold = available / 2 + .5
  const remaining = Math.max(0, available - won.team1 - won.team2)
  const unprojected = Math.max(0, available - projected.team1 - projected.team2)
  const progress = (n: number) => Math.max(0, Math.min(100, n / available * 100)) + '%'
  return <div className="ferda-board min-h-screen bg-[#faf6ee] text-[#103421]">
    <header className="ferda-cup-header">
      <div className="ferda-cup-title relative px-8"><p className="ferda-cup-kicker">The Ferda Cup</p><h1 className="font-serif text-2xl font-bold break-words">{data.name || 'Ferda Invitational'}</h1>
        <div className="absolute right-0 top-0 rounded bg-[#103421]"><OverflowMenu /></div>
        {fixedPoints && <small className="ferda-muted">{current ? `Round ${rounds.indexOf(current)+1} of ${rounds.length} · ` : ''}First to {fmt(threshold)} points</small>}
      </div>
      <div className="ferda-cup-teams">
        {(['team1','team2'] as const).map(side => <div key={side} className="ferda-cup-team min-w-0" data-side={side}>
          <strong className="flex items-center gap-2"><i aria-hidden="true" className="h-2 w-2 rounded-full shrink-0" style={{background:side === 'team1' ? '#006747' : '#c41e3a'}}/>{teams[side].name}</strong>
          <div className="flex items-baseline gap-2"><b className="text-4xl tabular-nums"><span className="sr-only">Points won </span>{fmt(won[side])}</b><small className="ferda-projection"><strong>{fmt(projected[side])}</strong><span>Projected</span></small></div>
        </div>)}
      </div>
      {fixedPoints && <div className="ferda-cup-progress">
        <div className="ferda-cup-track" role="img" aria-label={teams.team1.name+' '+fmt(won.team1)+' earned, '+fmt(projected.team1)+' projected; '+teams.team2.name+' '+fmt(won.team2)+' earned, '+fmt(projected.team2)+' projected; '+fmt(remaining)+' undecided'}>
          <span className="cup-earned one" style={{width:progress(won.team1)}} />
          <span className="cup-projected one" style={{width:progress(projected.team1-won.team1)}} />
          <span className="cup-unallocated" />
          <span className="cup-projected two" style={{width:progress(projected.team2-won.team2)}} />
          <span className="cup-earned two" style={{width:progress(won.team2)}} />
          <i aria-hidden="true" />
        </div>
        <div className="ferda-cup-meta"><span>{won.team1 >= threshold ? 'Victory secured' : fmt(threshold-won.team1)+' to win'}</span><span>{fmt(unprojected)} unprojected</span><span>{won.team2 >= threshold ? 'Victory secured' : fmt(threshold-won.team2)+' to win'}</span></div>
        <div className="ferda-cup-legend"><span><i /> Earned</span><span><i /> Projected</span></div>
      </div>}
    </header><TabNav />
    <div className="ferda-board-content"><ResumeMatch data={data} />
    {round && <section>
      <div className="ferda-round-label"><strong>Cup progression</strong><small>{rounds.length} rounds · swipe to browse</small></div>
      <nav aria-label="Cumulative Cup score by round" className="ferda-rounds">
        {rounds.map((item, i) => <button key={item.session.name} aria-pressed={item === round} aria-current={item === current ? 'step' : undefined}
          onClick={() => setSelected(item.session.name)} className="ferda-round">
          <small className="block">R{i + 1}</small>
          <strong className="block tabular-nums">{item.started ? fmt(item.cup.team1)+' – '+fmt(item.cup.team2) : '—'}</strong>
          <small className="block text-xs">{item.finished ? '✓ Final' : item.started ? 'Live' : item === current ? 'Up next' : 'Upcoming'}</small>
        </button>)}
      </nav>
      <div className="flex items-center justify-between border-b py-2"><strong>{round.session.name}</strong><small>{round.session.format}</small></div>
    <p className="text-sm text-[#60685e]">{round.started ? (round.points.team1 === round.points.team2 ? 'Round tied' : (round.points.team1 > round.points.team2 ? teams.team1.name : teams.team2.name) + (round.finished ? ' won' : ' leads')) + ' ' + fmt(Math.max(round.points.team1,round.points.team2)) + '–' + fmt(Math.min(round.points.team1,round.points.team2)) : 'Upcoming'}{round.started && !round.finished && ' · ' + round.rows.filter(row => row.status.holesPlayed && !row.status.isComplete).length + ' live'}</p>
    <div className="flex justify-between text-xs py-2 font-bold"><span>{teams.team1.name}</span><span>{teams.team2.name}</span></div><div className="ferda-match-list">
    {round.rows.map(({match,status}) => {
      const margin = status.result?.text ?? (Math.abs(status.t1Up)+(round.rules.scoring === 'Match Play' ? ' UP' : ' ahead'))
      const badge = <MatchLeadPill side={status.t1Up > 0 ? 'team1' : 'team2'} final={status.isComplete} label={margin} />
      return <Link key={match.id} to={base+'/match/'+encodeURIComponent(match.id)} className="ferda-match-row">
        <div className="ferda-match-side" data-leading={status.t1Up>0}><span>{match.team1Players.map(n=>n.split(' ')[0]).join(' / ')}</span>{status.t1Up>0 && badge}</div>
        <small className="text-xs text-center">{status.isComplete ? (status.t1Up ? 'Final' : 'Halved') : status.holesPlayed ? (status.t1Up ? 'Thru ' : 'Tied thru ')+status.holesPlayed : 'Upcoming'}</small>
        <div className="ferda-match-side text-right" data-leading={status.t1Up<0}><span>{match.team2Players.map(n=>n.split(' ')[0]).join(' / ')}</span>{status.t1Up<0 && badge}</div>
        {round.rules.scoring === 'Match Play' && status.holesPlayed > 0 && !status.isComplete && Math.abs(status.t1Up) === status.holesRemaining && <small className="col-span-3 text-xs text-[#496454]">{status.t1Up > 0 ? teams.team2.name : teams.team1.name} must win {status.holesRemaining === 1 ? 'the last hole' : 'all '+status.holesRemaining+' remaining holes'} to tie.</small>}
      </Link>
    })}</div></section>}
    <details><summary className="py-2">Individual player standings</summary>
        <PlayerLeaderboard sessions={sessions} players={players} courses={courses} /></details>
      </div>

      <footer className="text-center text-xs font-body text-gray-600 py-6">
        Live tournament leaderboard
      </footer>
    </div>
}

function LoadingSkeleton() {
  return (
    <div className="min-h-screen" style={{ background: '#FDF8E8' }}>
      {/* Hero skeleton */}
      <div
        className="px-4 py-8 text-center"
        style={{ background: 'linear-gradient(135deg, #004d34 0%, #006747 100%)' }}
      >
        <div className="h-3 w-40 bg-white/20 rounded mx-auto mb-3 animate-pulse" />
        <div className="h-7 w-56 bg-white/20 rounded mx-auto mb-4 animate-pulse" />
        <div className="h-12 w-48 bg-white/20 rounded mx-auto animate-pulse" />
      </div>

      <div className="px-3 py-4 flex flex-col gap-4">
        {[1, 2].map((i) => (
          <div key={i} className="rounded-xl overflow-hidden shadow-sm" style={{ border: '1px solid #e8e5d8', background: '#fff' }}>
            <div className="h-12 animate-pulse" style={{ background: '#f0ece0' }} />
            <div className="p-3 flex flex-col gap-2">
              {[1, 2, 3].map((j) => (
                <div key={j} className="h-12 rounded-lg animate-pulse" style={{ background: '#f5f3ec' }} />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
