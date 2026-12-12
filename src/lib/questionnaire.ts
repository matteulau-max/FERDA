export const questionnaireSeason = 2027
export const questionnaireTournament = 'ferda-invitational-2027'
export const questionnaireResultsPath = '/road-to-ferda/results'

export const groups = [
 {title:'Welcome to the Ferda', questions:[['returning','Have you played in a Ferda before?','Yes','No']]},
 {title:'Stay local or hit the road?',questions:[['location','Where would you prefer to play?','Strongly prefer local','Prefer local but open to travel','Prefer a destination trip','No preference'],['travel','Would travel affect your attendance?','No','Depends on cost and dates','Less likely to attend','Can only attend locally']]},
 {title:'When should we play?',questions:[['season','Preferred season','Early (April–May)','Mid (June–August)','Late (September–October)','No preference']]},
 {title:'Build your ideal Ferda',questions:[['cost','Cost preference','Keep costs as low as possible','Balance cost and quality','Willing to spend more for a better overall experience'],['golf','How much golf?','18 holes each day (36 total)','27 holes one day, 18 the other (45 total)','27 holes each day (54 total)','36 holes each day (72 total)','No preference'],['match','Match length','All 18-hole matches','Open to nine-hole matches'],['gambling','What’s your gambling preference?','Money on the whole match only','Money on the whole match and side bets','No gambling'],['handicap','Handicaps','Prefer all matches handicapped','Open to some gross matches'],['lodging','Accommodation preference','Shared house','Hotel / golf resort','Open to either']]},
]
export const months = ['April','May','June','July','August','September','October']

export const questions = groups.flatMap(group => group.questions)

export function questionnaireWeekends(month: number): string[] {
  const weekday = new Date(Date.UTC(questionnaireSeason, month + 3, 1)).getUTCDay()
  const saturday = 1 + (6 - weekday + 7) % 7
  const days = new Date(Date.UTC(questionnaireSeason, month + 4, 0)).getUTCDate()
  const weekends: string[] = []
  for (let day = saturday; day <= days; day += 7) {
    weekends.push(new Date(Date.UTC(questionnaireSeason, month + 3, day)).toISOString().slice(0, 10))
  }
  return weekends
}

const weekendDate = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })

export function formatQuestionnaireWeekend(date: string): string {
  const saturday = new Date(date + 'T00:00:00Z')
  const sunday = new Date(saturday.getTime() + 86_400_000)
  return weekendDate.format(saturday) + ' – ' + weekendDate.format(sunday)
}

export type QuestionnaireResponse = {
  playerName: string
  answers: Record<string, string>
  preferredMonths: string[]
  unavailableWeekends: string[]
  feedback: string
}

export type QuestionnaireResult = QuestionnaireResponse & { updatedAt: string }
