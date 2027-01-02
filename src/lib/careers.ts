import { courseForSession, sessionRules } from './holes'
import { calcMatchStatus, matchPoints } from './matchPlay'
import { computePayouts } from './payouts'
import { isTournamentComplete } from './tournamentCompletion'
import type { TournamentData } from './types'

type Result = 'wins' | 'losses' | 'halves'
function record(name: string) {
  return { name, wins: 0, losses: 0, halves: 0 }
}
type Records = Map<string, ReturnType<typeof record>>

function credit(records: Records, name: string, outcome: Result) {
  const key = name.trim().toLowerCase()
  const row = records.get(key) ?? record(name)
  row[outcome]++
  records.set(key, row)
}

function player(name: string) {
  return { ...record(name), points: 0, partners: new Map() as Records, opponents: new Map() as Records,
    cups: [] as string[], awards: [] as string[], net: null as number | null }
}

export function careers(events: { name: string; data: TournamentData }[]) {
  const players = new Map<string, ReturnType<typeof player>>()
  for (const { name, data } of events) {
    const get = (label: string) => {
      const key = label.trim().toLowerCase()
      if (!players.has(key)) players.set(key, player(label))
      return players.get(key)!
    }
    for (const session of data.sessions) {
      const rules = sessionRules(session)
      const course = courseForSession(data.courses, session)
      if (!course || rules.scoring === 'Total Stroke Play') continue
      for (const match of session.matches) {
        const status = calcMatchStatus(match, rules, data.players, course)
        if (!status.isComplete || !status.result) continue
        const points = matchPoints(status)
        for (const side of ['team1', 'team2'] as const) {
          const team = side === 'team1' ? match.team1Players : match.team2Players
          const rivals = side === 'team1' ? match.team2Players : match.team1Players
          const outcome = points[side] === 1 ? 'wins' : points[side] === 0 ? 'losses' : 'halves'
          for (const label of team) {
            const p = get(label)
            p[outcome]++
            p.points += points[side]
            for (const partner of team) if (partner !== label) credit(p.partners, partner, outcome)
            for (const rival of rivals) credit(p.opponents, rival, outcome)
          }
        }
      }
    }
    if (!isTournamentComplete(data)) continue
    const result = computePayouts(data, { longDrive: null, closestToPin: null })
    const { matchupStake, cup, golferBuyIn } = result.wagers
    for (const row of result.players) {
      const p = get(row.name)
      if (result.winningTeam === row.team) p.cups.push(name)
      if (result.bestGolfer === row.name) p.awards.push(name)
      if (matchupStake || cup || golferBuyIn) p.net = (p.net ?? 0) + row.total
    }
  }
  return [...players.values()].sort((a,b) => b.points - a.points || a.name.localeCompare(b.name))
}
