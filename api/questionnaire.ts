import type { VercelRequest, VercelResponse } from '@vercel/node'
import { getPool } from './_lib/db'
import { OrganizerAuthError, requireEventOrganizer } from './_lib/organizer-auth'
import { resolveTournament } from './_lib/tournament'
import { verifiedFerdaUser } from './_lib/verified-ferda-user'
import { questionnaireSeason, questionnaireTournament, type QuestionnaireResult } from '../src/lib/questionnaire'
import { mine, save, validateResponse } from './_lib/survey'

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
      const response = await mine(user.id)
      return res.status(200).json({ response })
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

    await save(user.id,response)
    return res.status(200).json({ saved: true })
  } catch (error) {
    if (error instanceof OrganizerAuthError) return res.status(error.status).json({ error: error.message })
    console.error('FERDA questionnaire request failed', error instanceof Error ? error.name : 'Unknown error')
    return res.status(500).json({ error: 'The questionnaire service is unavailable. Please try again.' })
  }
}
