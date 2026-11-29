import { useCallback, useState } from 'react'
import type { Match, Player, SessionCourse, SessionRules } from '../lib/types'
import { computeMatchStrokes, holeWinnerHighlights } from '../lib/matchPlay'
import { GolfGps } from './rangefinder/GolfGps'

type Props = {
  match: Match
  players: Player[]
  rules: SessionRules
  course: SessionCourse
  holeNumber: number
  onHoleChange: (delta: number) => void
  onScoreChange: (hole: number, side: 'team1' | 'team2', player: string, gross: number | '') => void
  onOpenRangefinder?: () => void
  team1Name: string
  team2Name: string
}

export function HoleScoreView({ match, players, rules, course, holeNumber, onHoleChange, onScoreChange, onOpenRangefinder, team1Name, team2Name }: Props) {
  const [scoresOpen, setScoresOpen] = useState(true)
  const [distance, setDistance] = useState<number | null>(null)
  const distanceChanged = useCallback((yards: number | null) => setDistance(yards), [])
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

  return <div className={`ferda-immersive-hole${scoresOpen ? " scores-open" : ""}`}>
    <div className="ferda-map-canvas"><GolfGps key={course.name} embeddedCourseName={course.name} selectedHole={hole.number} onEmbeddedHoleChange={onHoleChange} onDistanceChange={distanceChanged} /></div>
    <div className="ferda-hole-nav flex items-center justify-between rounded-xl bg-[#123d31] px-3 py-1 text-white">
      <button className="min-h-11 rounded-lg px-3 text-2xl text-white disabled:opacity-30" disabled={index <= 0} onClick={() => onHoleChange(-1)} aria-label="Previous hole">‹</button>
      <div className="text-center">
        <p className="font-serif text-base font-bold tabular-nums">Hole {hole.number}</p>
        <p className="text-xs font-semibold text-white">Par {hole.par} <span className="text-xs font-normal text-white/80">· Stroke index {hole.strokeIndex}</span></p>
        {distance !== null && <p className="text-xs text-white/80">Middle · {Math.round(distance)} yd</p>}
      </div>
      <button className="min-h-11 rounded-lg px-3 text-2xl text-white disabled:opacity-30" disabled={index >= holes.length - 1} onClick={() => onHoleChange(1)} aria-label="Next hole">›</button>
    </div>

    <aside className="ferda-score-rail"><button type="button" className="ferda-score-toggle" aria-expanded={scoresOpen} onClick={() => setScoresOpen(v => !v)}>{scoresOpen ? "Scores ›" : "‹ Scores"}</button>{scoresOpen && <><section className="ferda-score-list" aria-label={`Scores for hole ${hole.number}`}>
      <h2 className="sr-only">Enter scores</h2>
      {sides.map(side => <div key={side.key} className="overflow-hidden rounded-xl border border-[#e8e5d8] bg-white shadow-sm" style={winner?.side === side.key ? {border:"2px solid #c9e77d",boxShadow:"inset 0 0 0 1px #c9e77d33"} : undefined}>
        <p className="bg-[#e8f5ef] px-2 py-1 truncate text-[10px] font-bold uppercase tracking-wide text-[#006747]">{side.name}</p>
        {side.players.map(player => {
          const value = match.scores[hole.number]?.[side.key]?.[player]
          const strokes = rules.format === 'Scramble'
            ? (side.key === 'team1' ? allocatedStrokes.t1TeamStrokesPerHole[hole.number] : allocatedStrokes.t2TeamStrokesPerHole[hole.number]) ?? 0
            : (side.key === 'team1' ? allocatedStrokes.t1PlayerStrokes[player]?.[hole.number] : allocatedStrokes.t2PlayerStrokes[player]?.[hole.number]) ?? 0
          const net = value ? value - strokes : null
          return <div key={player} className={`flex flex-col items-stretch gap-0 border-t border-gray-100 px-1 py-0.5${winner?.side === side.key && winner.players.includes(player) ? " ferda-winning-score" : ""}`}>
            <span className="min-w-0 flex items-center justify-between gap-1 text-xs font-semibold text-[#19271f]">
              <span className="inline-flex flex-wrap items-center gap-1">
                <span className="ferda-player-name" title={player}>{player}</span>
                {strokes > 0 && <span aria-label={`${strokes} handicap ${strokes === 1 ? 'stroke' : 'strokes'} received on this hole`} title={`${strokes} handicap strokes on hole ${hole.number}`} className="ferda-handicap-dots inline-flex items-center gap-0.5">
                  {Array.from({ length: strokes }, (_, i) => <span aria-hidden="true" key={i} className="text-[10px] leading-none">●</span>)}
                </span>}
              </span>
              <span className="shrink-0 text-[10px] font-normal text-gray-500" style={winner ? winner.side === side.key && winner.players.includes(player) ? {color:"#e5ffad",fontWeight:800} : {opacity:.68} : undefined}>{net === null ? '' : `Net ${net}`}</span>
            </span>
            <div className="flex items-center justify-center gap-1">
              {!value ? <button type="button" onClick={() => onScoreChange(hole.number, side.key, player, hole.par)} className="min-h-10 w-full rounded-lg bg-[#006747] px-2 text-sm font-bold text-white" aria-label={`Enter par ${hole.par} for ${player}`}>+ {hole.par}</button> : <>
              <button type="button" aria-label={`Decrease ${player} score`} disabled={!value || value <= 1} onClick={() => onScoreChange(hole.number, side.key, player, value - 1)} className="h-10 w-10 rounded-lg border border-[#b8d1c2] bg-white text-xl font-bold text-[#006747] disabled:opacity-30">−</button>
              <span aria-live="polite" className="w-7 text-center text-xl font-bold tabular-nums text-[#19271f]" style={winner ? winner.side === side.key && winner.players.includes(player) ? {color:"#e5ffad",fontWeight:900} : {color:"#a5b5a9",fontWeight:500,opacity:.78} : undefined}>{value || '–'}</span>
              <button type="button" aria-label={`Increase ${player} score`} disabled={!!value && value >= 15} onClick={() => onScoreChange(hole.number, side.key, player, value ? value + 1 : hole.par)} className="h-11 w-11 rounded-lg bg-[#006747] text-xl font-bold text-white">+</button>
              </>}
            </div>
          </div>
        })}
      </div>)}
      
    </section>
    <div role="status" className="sr-only">{holeResult}</div>

    {onOpenRangefinder && <button type="button" onClick={onOpenRangefinder} className="ferda-slope-button">Slope ↗</button>}</>}</aside>

  </div>
}
