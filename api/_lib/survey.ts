import { getPool } from './db'
import {
  months,
  questionnaireSeason,
  questionnaireTournament,
  questionnaireWeekends,
  questions,
  type QuestionnaireResponse,
} from '../../src/lib/questionnaire'

const validWeekends = months.flatMap((_, month) => questionnaireWeekends(month))

function validateChoices(value: unknown, options: string[]): string[] | null {
  if (
    !Array.isArray(value) ||
    value.length > options.length ||
    !value.every(
      (choice) => typeof choice === 'string' && options.includes(choice),
    )
  )
    return null
  return [...new Set<string>(value)]
}

export function validateResponse(body: unknown): QuestionnaireResponse | null {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null
  const data = body as Record<string, unknown>
  const playerName =
    typeof data.playerName === 'string' ? data.playerName.trim() : ''
  if (
    !playerName ||
    playerName.length > 120 ||
    typeof data.feedback !== 'string' ||
    data.feedback.length > 2000
  )
    return null
  if (
    !data.answers ||
    typeof data.answers !== 'object' ||
    Array.isArray(data.answers)
  )
    return null
  const submitted = data.answers as Record<string, unknown>
  const answers: Record<string, string> = {}
  for (const [key, , ...options] of questions) {
    const value = submitted[key]
    if (typeof value !== 'string' || !options.includes(value)) return null
    answers[key] = value
  }
  const preferredMonths = validateChoices(data.preferredMonths, months)
  const unavailableWeekends = validateChoices(
    data.unavailableWeekends,
    validWeekends,
  )
  if (!preferredMonths || !unavailableWeekends) return null
  return {
    playerName,
    answers,
    preferredMonths,
    unavailableWeekends,
    feedback: data.feedback.trim(),
  }
}

export async function mine(id: string) {
  const { rows } = await getPool().query<QuestionnaireResponse>(
    `select player_name as "playerName", answers, preferred_months as "preferredMonths",
                to_json(unavailable_weekends) as "unavailableWeekends", feedback
           from public.ferda_questionnaire_responses
          where user_id = $1 and season = $2`,
    [id, questionnaireSeason],
  )
  return rows[0] ?? null
}
export async function save(id: string, response: QuestionnaireResponse) {
  await getPool().query(
    `insert into public.ferda_questionnaire_responses
         (user_id, season, player_name, answers, preferred_months, unavailable_weekends, feedback)
       values ($1, $2, $3, $4, $5, $6, $7)
       on conflict (user_id, season) do update set
         player_name = excluded.player_name, answers = excluded.answers,
         preferred_months = excluded.preferred_months, unavailable_weekends = excluded.unavailable_weekends,
         feedback = excluded.feedback, updated_at = now()`,
    [
      id,
      questionnaireSeason,
      response.playerName,
      JSON.stringify(response.answers),
      response.preferredMonths,
      response.unavailableWeekends,
      response.feedback,
    ],
  )
}
