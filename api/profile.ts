import { createHmac, timingSafeEqual } from 'node:crypto'
import type { VercelRequest, VercelResponse } from '@vercel/node'
import { getPool } from './_lib/db'
import { verifiedFerdaUser, validateProfileInput } from './_lib/verified-ferda-user'

/** Full profiles are private. The member view has a limited set of public fields. */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'private, no-store')
  res.setHeader('Vary', 'Authorization')
  if (req.method !== 'GET' && req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })
  try {
    const user = await verifiedFerdaUser(req)
    if (!user) return res.status(401).json({ error: 'Verified sign-in required' })
    const pool = getPool()
    if (req.method === 'GET' && req.query.view === 'members') {
      const query = typeof req.query.q === 'string' ? req.query.q.trim().slice(0,120) : ''
      const offset = Number(req.query.offset ?? 0)
      if (!Number.isSafeInteger(offset) || offset < 0) return res.status(400).json({ error:'Invalid page' })
      // Start with accounts so members without a player profile are included.
      // Never derive a display name from an email address or phone number.
      const { rows } = await pool.query(
        `with accounts as (
          select u.id, coalesce(nullif(trim(p.full_name),''),
            nullif(trim(u.raw_user_meta_data->>'full_name'),''),
            nullif(trim(u.raw_user_meta_data->>'name'),'')) as label,
            p.handicap_index, p.avatar_path
          from auth.users u left join public.player_profiles p on p.user_id=u.id
          where u.deleted_at is null
        ), members as (
          select id, case when label is null or label like '%@%' or
            length(regexp_replace(label,'[^0-9]','','g')) >= 5
            then 'Ferda member ' || upper(left(id::text,6))
            else left(label,120) end as name, handicap_index, avatar_path
          from accounts
        )
        select id,name,handicap_index,avatar_path from members
        where strpos(lower(name),lower($1))>0 order by lower(name),id limit 21 offset $2`,
        [query,offset],
      )
      return res.status(200).json({
        members:rows.slice(0,20).map(row=>({
          id:row.id, name:row.name, index:row.handicap_index,
          avatar:row.avatar_path?.startsWith(row.id+'/avatar.') ? row.avatar_path : null,
          self:row.id===user.id,
        })),
        more:rows.length>20,
      })
    }
    // A short-lived capability shared explicitly by a profile owner.
    if (req.method === 'POST' && req.body?.action === 'buddy') {
      const sign = (payload: string) => createHmac('sha256', process.env.DATABASE_URL!)
        .update('ferda:quick-buddy:v1:' + payload).digest('base64url')
      if (req.body.code === undefined) {
        const payload = user.id + '.' + (Date.now() + 86400000)
        return res.status(200).json({code: payload + '.' + sign(payload)})
      }
      const code = String(req.body.code)
      const parts = /^([a-f0-9-]{36})\.(\d{13})\.([a-zA-Z0-9_-]{43})$/.exec(code)
      if (!parts || Number(parts[2]) < Date.now() ||
          !timingSafeEqual(Buffer.from(parts[3]), Buffer.from(sign(parts[1]+'.'+parts[2])))) {
        return res.status(400).json({error:'Invalid or expired buddy code.'})
      }
      const { rows } = await pool.query('select full_name, handicap_index from public.player_profiles where user_id=$1', [parts[1]])
      if (!rows[0]?.full_name) return res.status(404).json({error:'Buddy profile incomplete.'})
      return res.status(200).json({name:rows[0].full_name, index:rows[0].handicap_index, id:parts[1]})
    }
    if (req.method === 'GET') {
      const result = await pool.query(
        'select full_name,phone,handicap_index,avatar_path,ghin_number from public.player_profiles where user_id=$1', [user.id],
      )
      return res.status(200).json({ email: user.email, userId: user.id, profile: result.rows[0] || null })
    }
    const body = req.body && typeof req.body === 'object' ? req.body as Record<string, unknown> : {}
    const input = validateProfileInput(body)
    if (!input) return res.status(400).json({ error: 'Enter valid name, phone and handicap index (-10 to 54)' })
    const ghin = body.ghinNumber === undefined ? undefined : typeof body.ghinNumber === 'string' ? body.ghinNumber.trim() : null
    if (ghin !== undefined && ghin !== '' && (ghin === null || !/^[0-9]{4,12}$/.test(ghin))) return res.status(400).json({ error: 'GHIN number must contain 4–12 digits' })
    // Accept only a fixed file in the caller's own avatar folder.
    const avatar = body.avatarPath === null ? null : body.avatarPath
    const validPath = typeof avatar === 'string' && ['jpg','png','webp'].some(ext => avatar === `${user.id}/avatar.${ext}`)
    if (avatar !== undefined && avatar !== null && !validPath) return res.status(400).json({ error: 'Invalid avatar path' })
    const result = await pool.query(
      `insert into public.player_profiles(user_id,full_name,phone,handicap_index,avatar_path,ghin_number)
       values($1,$2,$3,$4,$5,$6) on conflict(user_id) do update
       set full_name=excluded.full_name,phone=excluded.phone,handicap_index=excluded.handicap_index,
           avatar_path=coalesce(excluded.avatar_path,public.player_profiles.avatar_path),
           ghin_number=case when $7::boolean then excluded.ghin_number else public.player_profiles.ghin_number end,updated_at=now()
       returning full_name,phone,handicap_index,avatar_path,ghin_number`,
      [user.id,input.name,input.phone,input.handicap,validPath ? avatar : null,ghin || null,ghin !== undefined],
    )
    return res.status(200).json({ email: user.email, userId: user.id, profile: result.rows[0] })
  } catch (error) {
    console.error('Profile request failed', error instanceof Error ? error.name : 'Unknown')
    return res.status(503).json({ error: 'Profile service unavailable' })
  }
}
