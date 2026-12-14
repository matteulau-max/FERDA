import type { VercelRequest, VercelResponse } from '@vercel/node'
import { getPool } from './_lib/db'
import { OrganizerAuthError, requireEventOrganizer } from './_lib/organizer-auth'
import { resolveTournament } from './_lib/tournament'
import { verifiedFerdaUser } from './_lib/verified-ferda-user'
import {
  months, questionnaireSeason, questionnaireTournament, questionnaireWeekends, questions,
  type QuestionnaireResponse, type QuestionnaireResult,
} from '../src/lib/questionnaire'

const validWeekends = months.flatMap((_, month) => questionnaireWeekends(month))

function validateChoices(value: unknown, options: string[]): string[] | null {
  if (!Array.isArray(value) || value.length > options.length ||
      !value.every(choice => typeof choice === 'string' && options.includes(choice))) return null
  return [...new Set<string>(value)]
}

function validateResponse(body: unknown): QuestionnaireResponse | null {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null
  const data = body as Record<string, unknown>
  const playerName = typeof data.playerName === 'string' ? data.playerName.trim() : ''
  if (!playerName || playerName.length > 120 || typeof data.feedback !== 'string' || data.feedback.length > 2000) return null
  if (!data.answers || typeof data.answers !== 'object' || Array.isArray(data.answers)) return null
  const submitted = data.answers as Record<string, unknown>
  const answers: Record<string, string> = {}
  for (const [key, , ...options] of questions) {
    const value = submitted[key]
    if (typeof value !== 'string' || !options.includes(value)) return null
    answers[key] = value
  }
  const preferredMonths = validateChoices(data.preferredMonths, months)
  const unavailableWeekends = validateChoices(data.unavailableWeekends, validWeekends)
  if (!preferredMonths || !unavailableWeekends) return null
  return { playerName, answers, preferredMonths, unavailableWeekends, feedback: data.feedback.trim() }
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'private, no-store')
  res.setHeader('Vary', 'Authorization')
  if (req.method !== 'GET' && req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST')
    return res.status(405).json({ error: 'Method not allowed.' })
  }
  if (process.env.VERCEL_ENV === 'preview') {
    return res.status(503).json({ error: 'Response saving and results are available on the live site.' })
  }

  try {
    if (req.method === 'GET' && req.query.view === 'mine') {
      const user = await verifiedFerdaUser(req)
      if (!user) return res.status(401).json({ error: 'Please sign in again.' })
      const { rows } = await getPool().query<QuestionnaireResponse>(
        `select player_name as "playerName", answers, preferred_months as "preferredMonths",
                to_json(unavailable_weekends) as "unavailableWeekends", feedback
           from public.ferda_questionnaire_responses
          where user_id = $1 and season = $2`,
        [user.id, questionnaireSeason],
      )
      return res.status(200).json({ response: rows[0] ?? null })
    }

    if (req.method === 'GET') {
      if (!req.headers.authorization) throw new OrganizerAuthError(401, 'Organizer sign-in required.')
      const pool = getPool()
      const tournament = await resolveTournament(pool, questionnaireTournament)
      await requireEventOrganizer(req, pool, tournament.id)
      const { rows } = await pool.query<QuestionnaireResult>(
        `select player_name as "playerName", answers, preferred_months as "preferredMonths",
                to_json(unavailable_weekends) as "unavailableWeekends", feedback, updated_at as "updatedAt"
           from public.ferda_questionnaire_responses
          where season = $1 order by updated_at desc, player_name`,
        [questionnaireSeason],
      )
      return res.status(200).json({ responses: rows })
    }

    const user = await verifiedFerdaUser(req)
    if (!user) return res.status(401).json({ error: 'Your session expired. Sign in again before submitting.' })
    const response = validateResponse(req.body)
    if (!response) return res.status(400).json({ error: 'Check your name, answers and dates, then try again.' })

    await getPool().query(
      `insert into public.ferda_questionnaire_responses
         (user_id, season, player_name, answers, preferred_months, unavailable_weekends, feedback)
       values ($1, $2, $3, $4, $5, $6, $7)
       on conflict (user_id, season) do update set
         player_name = excluded.player_name, answers = excluded.answers,
         preferred_months = excluded.preferred_months, unavailable_weekends = excluded.unavailable_weekends,
         feedback = excluded.feedback, updated_at = now()`,
      [user.id, questionnaireSeason, response.playerName, JSON.stringify(response.answers),
        response.preferredMonths, response.unavailableWeekends, response.feedback],
    )
    return res.status(200).json({ saved: true })
  } catch (error) {
    if (error instanceof OrganizerAuthError) return res.status(error.status).json({ error: error.message })
    console.error('FERDA questionnaire request failed', error instanceof Error ? error.name : 'Unknown error')
    return res.status(500).json({ error: 'The questionnaire service is unavailable. Please try again.' })
  }
}
