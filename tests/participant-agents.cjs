// Run with TS_NODE_PROJECT=api/tsconfig.json node -r ts-node/register/transpile-only tests/participant-agents.cjs
const { PGlite } = require('@electric-sql/pglite')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { createHash, randomUUID } = require('node:crypto')
const db = new PGlite()
require('../api/_lib/db').getPool = () => db
const alice = randomUUID(),
  bob = randomUUID()
require('../api/_lib/verified-ferda-user').verifiedFerdaUser = async (req) =>
  req.headers.authorization === 'Bearer alice'
    ? { id: alice }
    : req.headers.authorization === 'Bearer bob'
      ? { id: bob }
      : null
const connections = require('../api/connections').default
const agents = require('../api/agents').default
async function call(fn, key, body, query = {}, code = 200) {
  const response = {
    code: 200,
    status(n) {
      this.code = n
      return this
    },
    json(data) {
      return data
    },
    setHeader() {},
    end() {},
  }
  const result = await fn(
    {
      headers: { authorization: 'Bearer ' + key },
      method: body ? 'POST' : 'GET',
      query,
      body,
    },
    response,
  )
  assert.equal(response.code, code, JSON.stringify(result))
  return result
}
async function test() {
  delete process.env.VERCEL_ENV
  delete process.env.ANTHROPIC_API_KEY
  process.env.FERDA_ORIGIN = 'https://example.org'
  await db.exec(`create schema auth;create role anon;create role authenticated;
 create table auth.users(id uuid primary key);
 insert into auth.users values ('${alice}'),('${bob}');
 create table tournaments(id uuid primary key,name text,slug text);
 insert into tournaments values(gen_random_uuid(),'Test','test');
 create table event_publications(tournament_id uuid,section text);
 create table event_schedule(tournament_id uuid,visibility text,title text,starts_at timestamptz,ends_at timestamptz,location text);
 insert into event_schedule select id,'draft','secret',now(),null,null from tournaments;
 insert into event_schedule select id,'published','public',now(),null,null from tournaments;
 create table player_profiles(user_id uuid primary key,full_name text,phone text,handicap_index numeric,updated_at timestamptz);`)
  for (const p of ['participant_agents', '2027_questionnaire_draft'])
    await db.exec(readFileSync('db/migrations/' + p + '.sql', 'utf8'))
  await db.exec(
    "insert into event_updates(tournament_id,message) select id,'Venue confirmed' from tournaments",
  )
  const create = (scopes) =>
    call(connections, 'alice', { action: 'create', label: 'test', scopes })
  const { token } = await create(['events'])
  const rest = (operation, body = {}, code = 200, key = token) =>
    call(agents, key, body, { operation }, code)
  const rpc = (method, params) =>
    call(agents, token, { jsonrpc: '2.0', id: 1, method, params })
  assert.equal((await rpc('initialize', {})).result.serverInfo.name, 'ferda')
  assert.deepEqual(
    (await rpc('tools/list')).result.tools.map((t) => t.name),
    ['event_guide'],
  )
  assert.equal((await rest('event_guide', { slug: 'test' })).schedule.length, 0)
  await db.exec(
    "insert into event_publications select id,'schedule' from tournaments",
  )
  const guide = JSON.parse(
    (
      await rpc('tools/call', {
        name: 'event_guide',
        arguments: { slug: 'test' },
      })
    ).result.content[0].text,
  )
  assert.deepEqual(
    guide.schedule.map((s) => s.title),
    ['public'],
  )
  assert.equal(guide.updates[0].message, 'Venue confirmed')
  await rest('my_profile', {}, 403)
  await rest('save_profile', {}, 403)
  const { token: full } = await create(['profile', 'edit', 'survey', 'submit'])
  const profile = { fullName: 'Alice', phone: '123456789', handicap: 9 }
  await rest('save_profile', profile, 400, full)
  await rest(
    'save_profile',
    { ...profile, confirmed: true, user_id: bob },
    400,
    full,
  )
  await rest('save_profile', { ...profile, confirmed: true }, 200, full)
  assert.equal(
    (await rest('my_profile', {}, 200, full)).profile.full_name,
    'Alice',
  )
  const { questions, season } = await rest('questionnaire', {}, 200, full)
  const survey = {
    playerName: 'Alice',
    season,
    answers: Object.fromEntries(questions.map((q) => [q.key, q.options[0]])),
    preferredMonths: [],
    unavailableWeekends: [],
    feedback: '',
    confirmed: true,
  }
  await rest('submit_questionnaire', survey, 200, full)
  assert.equal(
    (await rest('questionnaire', {}, 200, full)).response.playerName,
    'Alice',
  )
  const revoke = {
    action: 'revoke',
    id: (await call(connections, 'alice')).connections.find(
      (c) => c.scopes.length === 1,
    ).id,
  }
  await call(connections, 'bob', revoke)
  await rest('event_guide', { slug: 'test' })
  await call(connections, 'alice', revoke)
  await rest('event_guide', { slug: 'test' }, 401)
  const redirect_uri = 'https://client.example/callback'
  process.env.FERDA_CLIENTS = JSON.stringify([
    { id: 'test', redirect: redirect_uri },
  ])
  const verifier = 'x'.repeat(50)
  const auth = {
    action: 'authorize',
    client_id: 'test',
    redirect_uri,
    response_type: 'code',
    code_challenge_method: 'S256',
    code_challenge: createHash('sha256').update(verifier).digest('base64url'),
    scopes: ['events'],
  }
  await call(
    connections,
    'alice',
    { ...auth, redirect_uri: 'https://wrong.example/' },
    {},
    400,
  )
  const code = new URL(
    (await call(connections, 'alice', auth)).redirect,
  ).searchParams.get('code')
  const exchange = (code_verifier, status) =>
    call(
      connections,
      '',
      {
        grant_type: 'authorization_code',
        code_verifier,
        code,
        client_id: 'test',
        redirect_uri,
      },
      { mode: 'token' },
      status,
    )
  await exchange('y'.repeat(50), 400)
  await rest(
    'event_guide',
    { slug: 'test' },
    200,
    (await exchange(verifier, 200)).access_token,
  )
  await exchange(verifier, 400)
  await db.exec('update agent_grants set expires_at=now()')
  await rest('my_profile', {}, 401, full)
  const { eventHook } = require('../api/_lib/event-hook')
  const secret = 's'.repeat(40)
  process.env.FERDA_EVENT_HOOKS = JSON.stringify([
    { slug: 'test', url: 'https://example.org', secret },
  ])
  let delivered
  global.fetch = async (_, options) => {
    delivered = options
    return { ok: true }
  }
  await eventHook('other', 'announcement')
  assert.equal(delivered, undefined)
  await eventHook('test', 'announcement')
  assert.equal(
    delivered.headers['X-Ferda-Signature'],
    'sha256=' +
      require('node:crypto')
        .createHmac('sha256', secret)
        .update(delivered.body)
        .digest('hex'),
  )
  assert.deepEqual(Object.keys(JSON.parse(delivered.body)), [
    'id',
    'slug',
    'kind',
    'issuedAt',
  ])
  console.log('Participant API integration checks passed')
}
test()
  .catch((error) => {
    console.error(error)
    process.exitCode = 1
  })
  .finally(() => db.close())
