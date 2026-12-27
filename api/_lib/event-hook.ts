import { createHmac, randomUUID } from 'node:crypto'

// Destinations are operator-managed. Never send participant or draft data.
export async function eventHook(
  slug: string,
  kind: 'announcement' | 'schedule',
) {
  try {
    const hooks: { slug: string; url: string; secret: string }[] = JSON.parse(
      process.env.FERDA_EVENT_HOOKS || '[]',
    )
    const body = JSON.stringify({
      id: randomUUID(),
      slug,
      kind,
      issuedAt: new Date().toISOString(),
    })
    await Promise.all(
      hooks
        .filter((h) => h.slug === slug)
        .map(async (h) => {
          if (
            !h.url.startsWith('https://') ||
            !h.secret ||
            h.secret.length < 32
          )
            throw Error()
          const signature = createHmac('sha256', h.secret)
            .update(body)
            .digest('hex')
          const response = await fetch(h.url, {
            method: 'POST',
            redirect: 'error',
            signal: AbortSignal.timeout(2500),
            headers: {
              'Content-Type': 'application/json',
              'X-Ferda-Signature': 'sha256=' + signature,
            },
            body,
          })
          if (!response.ok) throw Error()
        }),
    )
  } catch {
    console.warn('Event webhook unavailable')
  }
}
