import { ask } from './_lib/assistant'
import type { VercelRequest, VercelResponse } from '@vercel/node'
import { randomBytes, createHash } from 'node:crypto'
import { getPool } from './_lib/db'
import { verifiedFerdaUser } from './_lib/verified-ferda-user'
import { permissions } from '../src/lib/agentScopes'

const hash = (s: string) => createHash('sha256').update(s).digest('base64url')
const secret = () => 'ferda_' + randomBytes(32).toString('base64url')
const origin = () => process.env.FERDA_ORIGIN
export async function grant(req: VercelRequest) {
  const value = /^Bearer (ferda_[\w-]{43})$/i.exec(
    req.headers.authorization || '',
  )?.[1]
  if (!value) return null
  const { rows } = await getPool().query(
    'select user_id,scopes from public.agent_grants where digest=$1 and challenge is null and expires_at>now()',
    [hash(value)],
  )
  return rows[0] as { user_id: string; scopes: string[] } | undefined
}
export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store')
  const root = origin()
  const bad = (error = 'invalid_request') => res.status(400).json({ error })
  try {
    const endpoint = req.query.mode
    if (endpoint === 'resource' || endpoint === 'issuer') {
      if (!root) return res.status(503).json({ error: 'OAuth not configured' })
      res.setHeader('Access-Control-Allow-Origin', '*')
      const scopes_supported = Object.keys(permissions)
      return res.json(
        endpoint === 'resource'
          ? {
              resource: root + '/api/agents',
              authorization_servers: [root],
              scopes_supported,
            }
          : {
              issuer: root,
              authorization_endpoint: root + '/agents',
              token_endpoint: root + '/api/connections?mode=token',
              response_types_supported: ['code'],
              grant_types_supported: ['authorization_code'],
              code_challenge_methods_supported: ['S256'],
              token_endpoint_auth_methods_supported: ['none'],
              scopes_supported,
            },
      )
    }
    const b = req.body || {}
    if (endpoint === 'token' && req.method === 'POST') {
      if (
        !root ||
        b.grant_type !== 'authorization_code' ||
        typeof b.code !== 'string' ||
        typeof b.code_verifier !== 'string' ||
        !/^[\w.~-]{43,128}$/.test(b.code_verifier) ||
        typeof b.client_id !== 'string' ||
        typeof b.redirect_uri !== 'string' ||
        (b.resource && b.resource !== root + '/api/agents')
      )
        return bad()
      const token = secret()
      const { rows } = await getPool().query(
        "update public.agent_grants set digest=$1,challenge=null,expires_at=now()+interval '30 days' where digest=$2 and challenge=$3 and client_id=$4 and redirect_uri=$5 and expires_at>now() returning scopes",
        [
          hash(token),
          hash(b.code),
          hash(b.code_verifier),
          b.client_id,
          b.redirect_uri,
        ],
      )
      if (!rows.length) return bad('invalid_grant')
      return res.json({
        access_token: token,
        expires_in: 2592000,
        token_type: 'Bearer',
        scope: rows[0].scopes.join(' '),
      })
    }
    const user = await verifiedFerdaUser(req)
    if (!user) return res.status(401).json({ error: 'Please sign in again.' })
    if (req.method === 'POST' && b.action === 'ask')
      return res.json(await ask(user.id, b.slug, b.prompt))
    const db = getPool()
    if (req.method === 'GET')
      return res.json({
        connections: (
          await db.query(
            'select id,label,scopes,expires_at from public.agent_grants where user_id=$1 and challenge is null and expires_at>now() order by expires_at desc',
            [user.id],
          )
        ).rows,
      })
    if (req.method !== 'POST') return res.status(405).end()
    if (b.action === 'revoke' && typeof b.id === 'string') {
      await db.query(
        'delete from public.agent_grants where user_id=$1 and id::text=$2',
        [user.id, b.id],
      )
      return res.json({ ok: true })
    }
    const scopes = b.scopes
    if (
      !Array.isArray(scopes) ||
      !scopes.length ||
      scopes.length > 5 ||
      !scopes.every(
        (s) => typeof s === 'string' && Object.keys(permissions).includes(s),
      )
    )
      return bad('invalid_scope')
    const token = secret()
    if (b.action === 'authorize') {
      const clients = JSON.parse(process.env.FERDA_CLIENTS || '[]')
      const client = clients.find(
        (c: { id: string; redirect: string }) =>
          c.id === b.client_id && c.redirect === b.redirect_uri,
      )
      if (
        !root ||
        !client ||
        !client.redirect.startsWith('https://') ||
        client.redirect.includes('#') ||
        b.response_type !== 'code' ||
        b.code_challenge_method !== 'S256' ||
        typeof b.code_challenge !== 'string' ||
        !/^[-\w]{43}$/.test(b.code_challenge) ||
        (b.resource && b.resource !== root + '/api/agents') ||
        !scopes.every((s) => (b.scope || 'events').split(' ').includes(s))
      )
        return bad('Check registered client, callback and PKCE settings.')
      const url = new URL(client.redirect)
      url.searchParams.set('code', token)
      if (b.state) url.searchParams.set('state', b.state)
      await db.query(
        "insert into public.agent_grants(user_id,label,scopes,digest,expires_at,client_id,redirect_uri,challenge) values($1,$2,$3,$4,now()+interval '2 minutes',$2,$5,$6)",
        [
          user.id,
          client.id,
          scopes,
          hash(token),
          client.redirect,
          b.code_challenge,
        ],
      )
      return res.json({ redirect: url.href })
    }
    if (
      b.action !== 'create' ||
      typeof b.label !== 'string' ||
      !b.label.trim() ||
      b.label.length > 60
    )
      return bad()
    await db.query(
      "insert into public.agent_grants(user_id,label,scopes,digest,expires_at) values($1,$2,$3,$4,now()+interval '30 days')",
      [user.id, b.label.trim(), scopes, hash(token)],
    )
    return res.json({ token })
  } catch {
    return res
      .status(503)
      .json({ error: 'Connections unavailable. Please try again.' })
  }
}
