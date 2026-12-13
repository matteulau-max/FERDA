import type { HoleSet } from './types'
import { holeNumbersFor } from './holes'

export type Golfer = { name: string; index: string; original?: string; id?: string }
export type Round = {
  course: string
  set: HoleSet
  golfers: Golfer[]
  handicap: boolean
  match: boolean
  scores: Record<number, number[]>
  pars: Record<number, number>
  hole: number
  finished?: string
}

export function freshRound(): Round {
  return {
    course: '',
    set: 'All 18',
    golfers: [{ name: '', index: '' }],
    handicap: false,
    match: false,
    scores: {},
    pars: {},
    hole: 1,
  }
}

export const roundKey = 'ferda.quick.v1'
export function readRound(): Round | null {
  try {
    const data = JSON.parse(localStorage.getItem(roundKey) || 'null')
    return data?.golfers?.length && data.scores && data.pars ? data : null
  } catch {
    return null
  }
}

// Casual allowance, not a rated course handicap. Spread strokes evenly
// across the selected holes, including plus indexes and multiple strokes.
export function standings(r: Round) {
  const holes = holeNumbersFor(r.set)
  const half = r.golfers.length / 2
  const allowances = r.golfers.map((g) =>
    r.handicap ? Math.round((Number(g.index) * holes.length) / 18) : 0,
  )
  const base = r.match ? Math.min(...allowances) : 0
  function strokes(h: number, i: number) {
    const n = holes.indexOf(h)
    const total = allowances[i] - base
    return Math.round(((n + 1) * total) / holes.length) - Math.round((n * total) / holes.length)
  }
  const complete = (h: number) => r.golfers.every((_, i) => r.scores[h]?.[i] > 0)
  const played = holes.filter(complete)
  const par = played.reduce((sum, h) => sum + (r.pars[h] || 0), 0)
  const knownPar = played.every((h) => !!r.pars[h])
  const players = r.golfers.map((g, i) => {
    const gross = played.reduce((sum, h) => sum + r.scores[h][i], 0)
    const net = played.reduce((sum, h) => sum - strokes(h, i), gross)
    return { ...g, gross, net }
  })
  const ranked = [...players].sort((a, b) => a.net - b.net)
  const leaders = ranked.filter((g) => g.net === ranked[0].net)
  const gap = ranked[1]?.net - ranked[0].net
  let lead = 0
  let thru = 0
  let closed = false
  if (r.match)
    for (const h of holes) {
      if (!complete(h)) break
      const net = r.golfers.map((_, i) => r.scores[h][i] - strokes(h, i))
      lead += Math.sign(Math.min(...net.slice(half)) - Math.min(...net.slice(0, half)))
      thru++
      if (Math.abs(lead) > holes.length - thru || thru === holes.length) {
        closed = true
        break
      }
    }
  const team = lead > 0 ? 'A' : 'B'
  const remaining = holes.length - thru
  const margin = closed && remaining ? Math.abs(lead) + ' & ' + remaining : Math.abs(lead) + ' up'
  const status = r.match
    ? (lead ? 'Team ' + team + ' ' + margin : closed ? 'Match tied' : 'All square') + ' · Thru ' + thru
    : (r.handicap ? 'Net' : 'Gross') + ' · ' + played.length + ' of ' + holes.length + ' holes'
  const title = r.match
    ? status
    : players.length === 1
      ? 'Round complete'
      : leaders.length > 1
        ? 'Tied for first'
        : ranked[0].name + ' wins!'
  return {
    holes,
    players,
    ranked,
    par,
    knownPar,
    gap,
    status,
    title,
    played,
    strokes,
    complete,
    canFinish: closed || played.length === holes.length,
  }
}

export const historyKey = 'ferda.quick.history.v1'
export function recentRounds(): Round[] {
  try {
    const stored = JSON.parse(localStorage.getItem(historyKey) || '[]')
    return Array.isArray(stored) ? stored : []
  } catch {
    return []
  }
}
