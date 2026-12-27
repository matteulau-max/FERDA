import type { VercelRequest, VercelResponse } from '@vercel/node'
import { guide } from './_lib/guide'

/** Public projection: never include draft items, RSVP names, balances or organizer data. */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=30')
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' })
  const slug = typeof req.query.t === 'string' ? req.query.t : ''
  if (!slug || slug.length > 120) return res.status(400).json({ error: 'Tournament required' })
  try {
    const data = await guide(slug)
    if (!data) return res.status(404).json({error:'Tournament not found'})
    return res.status(200).json(data)
  } catch (error) {
    console.error('Attendee info failed', error instanceof Error ? error.name : 'Unknown error')
    return res.status(500).json({ error: 'Event information unavailable' })
  }
}
