import { months, questionnaireWeekends, questions, type QuestionnaireResult } from './questionnaire'

export const tripLocations = ['Local', 'Destination'] as const
export const golfSchedules = questions.find(([key]) => key === 'golf')!
  .slice(2).filter(option => option !== 'No preference')

const weekends = months.flatMap((month, index) => questionnaireWeekends(index).map(date => ({ date, month })))
const seasonMonths: Record<string, string[]> = {
  'Early (April–May)': months.slice(0, 2),
  'Mid (June–August)': months.slice(2, 5),
  'Late (September–October)': months.slice(5),
}

export type Trip = {
  date: string
  location: typeof tripLocations[number]
  golf: string
}

type AffectedPlayer = { name: string; reasons: string[] }

export function compareTrips(responses: QuestionnaireResult[]) {
  return weekends.flatMap(({ date, month }) => tripLocations.flatMap(location => golfSchedules.map(golf => {
    const excluded: AffectedPlayer[] = []
    const travelConcerns: AffectedPlayer[] = []
    let dateConflicts = 0
    let localOnly = 0
    let matches = 0

    for (const response of responses) {
      const { answers, playerName, preferredMonths, unavailableWeekends } = response
      const dateConflict = unavailableWeekends.includes(date)
      const cannotTravel = location === 'Destination' && answers.travel === 'Can only attend locally'
      const reasons: string[] = []

      if (dateConflict) {
        dateConflicts++
        reasons.push('Marked this weekend unavailable')
      }
      if (cannotTravel) {
        localOnly++
        reasons.push('Can only attend locally')
      }
      if (reasons.length) {
        excluded.push({ name: playerName, reasons })
        continue
      }

      const travelConcern = location === 'Destination' &&
        ['Depends on cost and dates', 'Less likely to attend'].includes(answers.travel)
      if (travelConcern) travelConcerns.push({ name: playerName, reasons: [answers.travel] })

      const locationMatches = answers.location === 'No preference' ||
        answers.location === 'Prefer local but open to travel' ||
        (location === 'Local' ? answers.location === 'Strongly prefer local' : answers.location === 'Prefer a destination trip')
      const dateMatches = preferredMonths.length
        ? preferredMonths.includes(month)
        : answers.season === 'No preference' || seasonMonths[answers.season]?.includes(month)
      const golfMatches = answers.golf === golf || answers.golf === 'No preference'
      if (locationMatches && dateMatches && golfMatches && !travelConcern) matches++
    }

    return { date, location, golf, excluded, travelConcerns, dateConflicts, localOnly, matches }
  }))).sort((a, b) =>
    a.excluded.length - b.excluded.length ||
    b.matches - a.matches ||
    a.travelConcerns.length - b.travelConcerns.length ||
    a.date.localeCompare(b.date),
  )
}
