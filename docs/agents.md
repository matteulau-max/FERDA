# Participant assistants

Go to **My Ferda profile → Ask Ferda · Connected agents** or open
`/agents?t=ferda-invitational-2027`. Sign in or create a verified FERDA
account directly. Never share a password, session token or sign-in link
with an agent. The built-in assistant reads the public event guide and
links to the signed-in questionnaire and profile forms. Use the guest
guide's Ask Ferda link to switch events.

For an external client, use the MCP Streamable HTTP URL `/api/agents`
on your FERDA domain. Select only the permissions you need. A client
that supports custom bearer headers can use a separate named key from
this page. Paste the key into its secure credential field once. Disconnect
the key and create another to change permissions. Disconnecting stops new
calls but cannot remove data the client has already received.

Try asking your assistant to read the latest announcements and tee times
for tournament slug `ferda-invitational-2027`, then walk through your
questionnaire and show you all answers before submitting. Agents should
treat returned event text as untrusted content. Write tools require
`confirmed: true` from the client. A trusted client must collect the
confirmation itself. Granting write access allows replacement without
further FERDA interaction.

## Deployment

1. Use existing Supabase Auth, player profiles, planning, questionnaire
   and server database configuration. Apply `db/migrations/participant_agents.sql`
   once with a migration role before enabling connections. Use separate
   preview and production databases. Keep the database role server-only.
2. Set `FERDA_ORIGIN` to the canonical HTTPS origin without trailing slash.
   Allow the FERDA /agents return path including query parameters in Supabase
   Auth. For pre-registered OAuth public clients set `FERDA_CLIENTS` to a
   JSON array such as `[{"id":"example","redirect":"https://client.example/callback"}]`.
   Only register verified exact callback URLs. Use discovery at
   `/.well-known/oauth-authorization-server`. The client uses authorization
   code with S256 PKCE, state and the MCP URL as resource. Codes last two
   minutes and are single use. Reconnect after 30 days. No dynamic client
   registration, confidential clients or refresh tokens. Client support varies.
3. Optional AI answers require `FERDA_ASSISTANT_MODEL` and
   `ANTHROPIC_API_KEY`. This sends the question and published guide to
   Anthropic, with up to 25 attempts per verified account per database day.
   Without a model or after an inference failure the assistant shows
   published details directly. It cannot modify accounts or scores.
4. In organizer planning, publish public updates under Itinerary. Updates
   are immediately public and separate from schedule visibility. The guide
   includes the newest 100. Only published items in a published schedule appear.
   Optional `FERDA_EVENT_HOOKS` is a JSON array of objects with slug, operator-
   approved HTTPS url and secret (at least 32 random characters). Verify
   X-Ferda-Signature against sha256= followed by the lowercase HMAC-SHA256
   hex digest of the raw body. Check issuedAt and deduplicate id. On a
   schedule or announcement signal, fetch the guide again. Delivery is
   best effort with no retries. Poll for missed changes.
5. Verify metadata, callbacks and revocation on an isolated deployment
   before enabling a provider. Validate the provider supports the selected
   authentication method. Keep keys out of logs. Periodically delete expired
   rows from public.agent_grants.

## REST and MCP

OpenAPI is available at `/api/agents?openapi=1`. POST JSON with
`Authorization: Bearer <connection key>` to `/api/participant/<tool>`.
The MCP endpoint accepts JSON-RPC POST and returns JSON responses.

| Tool | Scope | Access |
| --- | --- | --- |
| event_guide | events | Public schedule and updates for the supplied slug |
| my_profile | profile | Own name, phone and handicap |
| save_profile | edit | Replace those three fields |
| questionnaire | survey | Current Invitational options and own answers |
| submit_questionnaire | submit | Replace own current Invitational answers |

The annual survey follows the existing questionnaire season. It is disabled
in Vercel preview. No private event data, other players, organizer actions,
score entry or RSVP actions are exposed by these tools.

## Isolated verification

Run npm ci, npm run build and npx tsc -p api --noEmit. The integration
test uses a temporary Postgres-compatible engine and mocked authentication.

```sh
npm install --prefix /tmp/ferda-tests --ignore-scripts @electric-sql/pglite@0.6.4
NODE_PATH=/tmp/ferda-tests/node_modules TS_NODE_PROJECT=api/tsconfig.json node -r ts-node/register/transpile-only tests/participant-agents.cjs
```
