import { MatchLeadPill } from './MatchLeadPill'
import { flushSync } from 'react-dom'
import { RangefinderDialog } from './rangefinder/Rangefinder'
import { forwardRef, useImperativeHandle, type ReactNode, useCallback, useRef, useState } from 'react'
import type { Match, Player, SessionCourse, SessionRules } from '../lib/types'
import { calcMatchStatus, computeMatchStrokes, holeWinnerHighlights } from '../lib/matchPlay'
import { GolfGps } from './rangefinder/GolfGps'

import './match-hole.css'


type Props = {
  eventPoints: { team1: number; team2: number }
  sessionMatches: Match[]
  statusLine: string
  match: Match
  players: Player[]
  rules: SessionRules
  course: SessionCourse
  holeNumber: number
  onHoleChange: (delta: number) => void
  onScoreChange: (hole: number, side: 'team1' | 'team2', player: string, gross: number | '') => void
  team1Name: string
  team2Name: string
}

export function HoleScoreView({ eventPoints, sessionMatches, statusLine, match, players, rules, course, holeNumber, onHoleChange, onScoreChange, team1Name, team2Name }: Props) {
  const [receipt, setReceipt] = useState<{ next: number; text: string } | null>(null)
  const [scoresOpen, setScoresOpen] = useState(false)
  const [matchesOpen, setMatchesOpen] = useState(false)
  const map = useRef<MapActions>(null)
  const allocatedStrokes = computeMatchStrokes(match, rules, players, course)
  const hole = course.holes.find(h => h.number === holeNumber)
  if (!hole) return <p className="p-4 text-sm">This hole is not on the selected scorecard.</p>
  const sides = [
    { key: 'team1' as const, name: team1Name, players: rules.format === 'Scramble' ? match.team1Players.slice(0, 1) : match.team1Players },
    { key: 'team2' as const, name: team2Name, players: rules.format === 'Scramble' ? match.team2Players.slice(0, 1) : match.team2Players },
  ]
  const winner = holeWinnerHighlights(match, rules, players, course)[hole.number]
  const scored = sides.every(side => side.players.length > 0 && side.players.every(player => (match.scores[hole.number]?.[side.key]?.[player] ?? 0) > 0))
  const holeResult = winner ? `${winner.side === "team1" ? team1Name : team2Name} ${rules.scoring === "Match Play" ? "wins hole" : "lower net"}` : scored ? (rules.scoring === "Match Play" ? "Hole halved" : "Net tied") : "Hole in play"
  const holes = [...course.holes].sort((a, b) => a.number - b.number)
  const index = holes.findIndex(h => h.number === holeNumber)

  const nextHole = holes[index + 1]
  const strokesFor = (side: 'team1' | 'team2', player: string) => {
    if (rules.format === 'Scramble') {
      const strokes = side === 'team1' ? allocatedStrokes.t1TeamStrokesPerHole : allocatedStrokes.t2TeamStrokesPerHole
      return strokes[hole.number] ?? 0
    }
    const strokes = side === 'team1' ? allocatedStrokes.t1PlayerStrokes : allocatedStrokes.t2PlayerStrokes
    return strokes[player]?.[hole.number] ?? 0
  }
  const names = [team1Name, team2Name].map(name => name.trim().toUpperCase())
  let prefix = 1
  while (prefix < Math.max(...names.map(n => n.length)) && names[0].slice(0, prefix) === names[1].slice(0, prefix)) prefix++
  const firstNames = (names: string[]) => names.map(name => name.trim().split(/\s+/)[0]).join(' / ')
  const initials = names[0] === names[1] ? ['T1', 'T2'] : names.map(n => n.slice(0, prefix))
  const points = [eventPoints.team1, eventPoints.team2].map(n => n % 1 === 0.5 ? (Math.floor(n) || '') + '½' : String(n))
  return <div className="club-hole">
    <nav className="club-hole-nav" aria-label="Hole selection">
      <button disabled={index <= 0} onClick={() => { setReceipt(null); map.current?.closeSlope(); onHoleChange(-1) }} aria-label="Previous hole">‹</button>
      <strong>Hole {hole.number}　 Par {hole.par}</strong>
      <button disabled={index >= holes.length - 1} onClick={() => { setReceipt(null); map.current?.closeSlope(); onHoleChange(1) }} aria-label="Next hole">›</button>
    </nav>
    {rules.useHandicap && <div className="club-strokes"><strong>Strokes</strong>{sides.flatMap(side => side.players.map(player =>
      <span key={side.key + player} title={rules.format === 'Scramble' ? side.name : player}>{rules.format === 'Scramble' ? side.name : firstNames([player])} <b>{strokesFor(side.key, player)}</b></span>
    ))}</div>}
    {receipt?.next === holeNumber && <div className="club-hole-receipt" role="status">{receipt.text}<button onClick={() => {setReceipt(null); onHoleChange(-1); setScoresOpen(true)}}>Edit previous</button></div>}
    <PlayingMap ref={map} courseName={course.name} holeNumber={hole.number} onHoleChange={onHoleChange}
      matchesOpen={matchesOpen} closeMatches={() => setMatchesOpen(false)}>
      <button className="club-points" aria-expanded={matchesOpen} aria-label={`Session matches. ${team1Name} ${points[0]}, ${team2Name} ${points[1]}`} onClick={() => { map.current?.closeSlope(); setMatchesOpen(!matchesOpen) }}>
        <span>{initials.map((name, i) => <span key={i} style={{fontWeight: (i === 0 ? eventPoints.team1 > eventPoints.team2 : eventPoints.team2 > eventPoints.team1) ? 750 : 450}}>{i > 0 && ' · '}{name} {points[i]}</span>)}</span>
      </button>
      {matchesOpen && <section className="club-match-pop" aria-label="Session matches">
        <header><strong>Session matches</strong><small>{team1Name} {points[0]} – {points[1]} {team2Name} · Event points</small></header>
        {[match, ...sessionMatches.filter(m => m.id !== match.id)].map(m => {
          const state = calcMatchStatus(m, rules, players, course)
          const lead = Math.abs(state.t1Up)
          const leader = state.isComplete ? state.result?.winner : state.t1Up > 0 ? 'team1' : state.t1Up < 0 ? 'team2' : null
          const margin = state.isComplete && state.result ? 'Won ' + state.result.text : lead ? lead + (rules.scoring === 'Match Play' ? ' UP' : ' ahead') : 'Tied'
          return <div className="club-match-line" key={m.id} data-current={m.id === match.id}>
            <span title={m.team1Players.join(' / ')}>{firstNames(m.team1Players)}{leader === 'team1' && <span className="block"><MatchLeadPill side={leader} final={state.isComplete} label={margin} /></span>}</span>
            <small>{state.isComplete ? 'Final' : state.holesPlayed ? 'Thru ' + state.holesPlayed : 'Upcoming'}{(!leader || leader === 'halved') && state.holesPlayed > 0 && <b>Tied</b>}</small>
            <span title={m.team2Players.join(' / ')}>{firstNames(m.team2Players)}{leader === 'team2' && <span className="block"><MatchLeadPill side={leader} final={state.isComplete} label={margin} /></span>}</span>
          </div>
        })}
      </section>}
    </PlayingMap>
    {scoresOpen ? <section className="club-sheet" aria-label={`Hole ${hole.number} scores`}>
      <div className="club-grip" /><h2>Hole {hole.number} scores</h2>
      <p className="club-caption">{rules.format} · Gross strokes</p>
      <div className="club-teams">{sides.map(side => <b key={side.key} data-winner={winner?.side === side.key}>{side.name}</b>)}</div>
      {sides.map(side => side.players.map(player => {
          const value = match.scores[hole.number]?.[side.key]?.[player]
          const strokes = strokesFor(side.key, player)
          const net = value ? value - strokes : null
          const counting = winner?.side === side.key && winner.players.includes(player)
          return <div className="club-row" key={side.key + player}>
            <span>{rules.format === 'Scramble' ? side.name : player}{strokes !== 0 && <small>{net === null ? `Hcp ${strokes}` : `Net ${net}`}</small>}</span>
            {value ? <><button aria-label={`Decrease ${player} score`} disabled={value <= 1} onClick={() => onScoreChange(hole.number, side.key, player, value - 1)}>−</button><b data-counting={counting}>{value}</b><button aria-label={`Increase ${player} score`} disabled={value >= 15} onClick={() => onScoreChange(hole.number, side.key, player, value + 1)}>+</button></> :
              <button className="club-par" onClick={() => onScoreChange(hole.number, side.key, player, hole.par)}>Enter par {hole.par}</button>}
          </div>
      }))}
      <button className="club-action club-done" onClick={() => {
        setScoresOpen(false)
        if (scored && nextHole) {
          setReceipt({ next: nextHole.number, text: `Hole ${hole.number} · ${holeResult}` })
          map.current?.closeSlope()
          onHoleChange(1)
        }
      }}>{scored && nextHole ? `Done · Hole ${nextHole.number} →` : 'Done'}</button>
    </section> : <footer className="club-dock">
      <div><strong>{winner && rules.scoring === 'Match Play' ? `${winner.side === 'team1' ? team1Name : team2Name} won Hole ${hole.number}` : holeResult}</strong><small>{statusLine}</small></div>
      <button className="club-action" onClick={() => { map.current?.closeLayers(); setScoresOpen(true) }}>{scored ? 'Edit scores' : 'Enter scores'}</button>
    </footer>}
  </div>
}

export type MapActions = { closeSlope: () => void; closeLayers: () => void }
type MapProps = {
  courseName: string
  holeNumber: number
  onHoleChange: (delta: number) => void
  matchesOpen?: boolean
  closeMatches?: () => void
  children?: ReactNode
}

export const PlayingMap = forwardRef<MapActions, MapProps>(function PlayingMap(
  {courseName, holeNumber, onHoleChange, matchesOpen = false, closeMatches, children}, ref
) {
  const [layersOpen, setLayersOpen] = useState(false)
  const [slopeOpen, setSlopeOpen] = useState(false)
  const startCamera = useRef<HTMLButtonElement>(null)
  const [gps, setGps] = useState<{ yards: number | null; target: string }>({ yards: null, target: '' })
  const updateGps = useCallback((yards: number | null, target: string) => setGps({ yards, target }), [])
  function openSlope() {
    // Mount the video first and request motion in the original tap on iOS.
    closeMatches?.()
    flushSync(() => setSlopeOpen(true))
    startCamera.current?.click()
  }
  useImperativeHandle(ref, () => ({
    closeSlope: () => setSlopeOpen(false),
    closeLayers: () => setLayersOpen(false),
  }), [])
  return (
    <div className="club-map" data-layers={layersOpen} data-matches={matchesOpen}>
      <div className="ferda-map-canvas"><GolfGps key={courseName} embeddedCourseName={courseName} selectedHole={holeNumber} onEmbeddedHoleChange={onHoleChange} onDistanceChange={updateGps} requestSlopeGps={slopeOpen} /></div>
      <button className="club-layers" aria-label="Map options" aria-expanded={layersOpen} onClick={() => setLayersOpen(!layersOpen)}><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="m2 8 10-6 10 6-10 6Z M2 12l10 6 10-6 M2 16l10 6 10-6"/></svg></button>
      <button className="club-slope" aria-expanded={slopeOpen} onClick={slopeOpen ? () => setSlopeOpen(false) : openSlope} aria-label={slopeOpen ? 'Close slope camera' : 'Open slope camera'}>Slope ↗</button>
      {children}
      {slopeOpen && <RangefinderDialog onClose={() => setSlopeOpen(false)} context={`${courseName} · Hole ${holeNumber}`} holeGps={gps} startRef={startCamera} />}
    </div>
  )
})
