import { scrambleTeamHandicap } from './handicap'
import type { HoleSet } from './types'
import { holeNumbersFor } from './holes'

export type Golfer = { team?: 'A' | 'B'; name: string; index: string; original?: string; id?: string }
export type Round = {
  course: string
  set: HoleSet
  golfers: Golfer[]
  handicap: boolean
  format?: 'Individual' | 'Best ball' | 'Scramble'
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
    format: 'Individual',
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

// Rounds saved before the format picker used roster order for four-ball.
export function gameFormat(r: Round) {
  return r.format ?? (r.match && r.golfers.length === 4 ? 'Best ball' : 'Individual')
}
export function teamOf(r: Round, i: number) {
  return r.golfers[i].team ?? (r.format ? (i % 2 === 0 ? 'A' : 'B') : i < r.golfers.length / 2 ? 'A' : 'B')
}

export function formatIssue(r: Round) {
  if (gameFormat(r) === 'Individual')
    return r.match && r.golfers.length !== 2 ? 'Singles match play needs exactly two players.' : ''
  const a = r.golfers.filter((_, i) => teamOf(r, i) === 'A').length
  if (r.golfers.length < 3) return 'Add three or four players for 2 vs 1 or 2 vs 2.'
  if (Math.max(a, r.golfers.length - a) > 2) return 'Choose up to two players per team.'
  return ''
}

// Casual allowance, not a rated course handicap. Spread strokes evenly
// across the selected holes, including plus indexes and multiple strokes.
export function standings(r: Round) {
  const holes = holeNumbersFor(r.set)
  const format = gameFormat(r)
  const scramble = format === 'Scramble'
  const sides = ['A', 'B'].map((team) => {
    const members = r.golfers.flatMap((_, i) => (teamOf(r, i) === team ? [i] : []))
    return { name: 'Team ' + team, members, roster: members.map((i) => r.golfers[i].name).join(' & ') }
  })
  const entries = scramble ? sides : r.golfers.map((g, i) => ({ name: g.name, roster: '', members: [i] }))
  const personal = r.golfers.map((g) => (r.handicap ? Math.round((Number(g.index) * holes.length) / 18) : 0))
  const allowances = entries.map((entry) =>
    entry.members.length === 2
      ? scrambleTeamHandicap(entry.members.map((i) => personal[i]))
      : personal[entry.members[0]],
  )
  const base = r.match ? Math.min(...allowances) : 0
  function strokes(h: number, i: number) {
    const n = holes.indexOf(h)
    const total = allowances[i] - base
    return Math.round(((n + 1) * total) / holes.length) - Math.round((n * total) / holes.length)
  }
  const complete = (h: number) => entries.every((_, i) => r.scores[h]?.[i] > 0)
  const played = holes.filter(complete)
  const par = played.reduce((sum, h) => sum + (r.pars[h] || 0), 0)
  const knownPar = played.every((h) => !!r.pars[h])
  const players = entries.map((g, i) => {
    const gross = played.reduce((sum, h) => sum + r.scores[h][i], 0)
    const net = played.reduce((sum, h) => sum - strokes(h, i), gross)
    return { ...g, gross, net }
  })
  function holeScore(h: number, i: number, net: boolean) {
    const indexes = format === 'Best ball' ? sides[i].members : [i]
    return Math.min(...indexes.map((j) => r.scores[h][j] - (net ? strokes(h, j) : 0)))
  }
  const competitors =
    format === 'Best ball'
      ? sides.map((side, i) => ({
          ...side,
          gross: played.reduce((sum, h) => sum + holeScore(h, i, false), 0),
          net: played.reduce((sum, h) => sum + holeScore(h, i, true), 0),
        }))
      : players
  const ranked = [...competitors].sort((a, b) => a.net - b.net)
  const leaders = ranked.filter((g) => g.net === ranked[0].net)
  const gap = ranked[1]?.net - ranked[0].net
  let lead = 0
  let thru = 0
  let closed = false
  if (r.match)
    for (const h of holes) {
      if (!complete(h)) break
      lead += Math.sign(holeScore(h, 1, true) - holeScore(h, 0, true))
      thru++
      if (Math.abs(lead) > holes.length - thru || thru === holes.length) {
        closed = true
        break
      }
    }
  const leader = competitors[lead > 0 ? 0 : 1]?.name
  const remaining = holes.length - thru
  const margin = closed && remaining ? Math.abs(lead) + ' & ' + remaining : Math.abs(lead) + ' up'
  const status = r.match
    ? (lead ? leader + ' ' + margin : closed ? 'Match tied' : 'All square') + ' · Thru ' + thru
    : (r.handicap ? 'Net' : 'Gross') +
      ' · ' +
      (format === 'Individual'
        ? played.length + ' of ' + holes.length + ' holes'
        : 'A ' +
          competitors[0].net +
          ' · B ' +
          competitors[1].net +
          ' · ' +
          played.length +
          '/' +
          holes.length)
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
