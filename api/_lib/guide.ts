import { getPool } from './db'
export async function guide(slug: string) {
  const pool = getPool()
  const tournament = await pool.query(
    'select id,name,slug from public.tournaments where slug=$1 limit 1',
    [slug],
  )
  if (!tournament.rows[0]) return null
  const { id, name } = tournament.rows[0]
  const published = await pool.query(
    'select section from public.event_publications where tournament_id=$1',
    [id],
  )
  const sections = published.rows.map((row) => row.section as string)
  const schedule = sections.includes('schedule')
    ? await pool.query(
        "select title,starts_at,ends_at,location from public.event_schedule where tournament_id=$1 and visibility='published' order by starts_at",
        [id],
      )
    : { rows: [] }
  // Keep the existing guest schedule available during migration rollout.
  const updates = await pool
    .query(
      'select id,message,published_at from public.event_updates where tournament_id=$1 order by published_at desc limit 100',
      [id],
    )
    .catch((error) => {
      if (error.code === '42P01') return { rows: [] }
      throw error
    })
  return {
    name,
    slug,
    updates: updates.rows,
    publishedSections: sections.filter((section) => section === 'schedule'),
    schedule: schedule.rows,
  }
}
