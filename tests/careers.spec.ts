import { test, expect } from '@playwright/test'
import { careers } from '../src/lib/careers'
import { MOCK_TOURNAMENT } from '../src/lib/mockData'

test('career stats distinguish halves, pooled rounds and partial archives', () => {
  const data = structuredClone(MOCK_TOURNAMENT)
  const round = data.sessions[0]
  const match = round.matches[0]
  data.sessions = [round]
  round.matches = [match]
  round.holeSet = 'Front 9'
  round.useHandicap = false
  data.manual = { wagers: { matchupStake: 10, cup: 5 } }
  const events = [{ name: 'First', data }]
  const matt = () => careers(events).find(p => p.name === 'Matt')
  expect(matt()?.net).toBe(15)
  for (const score of Object.values(match.scores)) score.team2.Danny = score.team1.Matt
  expect(matt()).toMatchObject({ halves: 1, points: 0.5, net: 0 })
  events.push({ name: 'Second', data: structuredClone(data) })
  expect(matt()?.points).toBe(1)
  expect(matt()?.opponents.get('danny')?.halves).toBe(2)
  events.pop()
  round.scoring = 'Total Stroke Play'
  expect(matt()?.points).toBe(0)
  expect(matt()?.opponents.size).toBe(0)
  round.scoring = 'Match Play'
  delete match.scores[9]
  expect(matt()).toBeUndefined()
})
