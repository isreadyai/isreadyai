import { ANALYTICS_CONSENT_COOKIE } from './analytics-consent'

// MARK: - GA4 server-side conversion events (Measurement Protocol)

const GA_ID = process.env.GA_MEASUREMENT_ID ?? ''
const MP_SECRET = process.env.GA_MP_API_SECRET ?? ''

export interface IGaSession {
  clientId: string
  sessionId: string | null
}

/**
 * Existing GA cookies can outlive a visitor's consent. Check the choice before
 * reading analytics IDs for server-side attribution.
 */
export function gaSessionFromCookies(
  read: (name: string) => string | undefined,
  allowed?: boolean,
): IGaSession | null {
  const choice = read(ANALYTICS_CONSENT_COOKIE)
  if (choice === 'denied') {
    return null
  }
  // Opt-out countries may attribute without a grant cookie. Callers pass that
  // flag. Omitted, the historical rule stands: only an explicit grant counts.
  if (!(allowed ?? choice === 'granted')) {
    return null
  }
  const ga = read('_ga')
  if (ga === undefined) {
    return null
  }
  const clientId = ga.split('.').slice(2).join('.')
  if (clientId === '') {
    return null
  }
  const session = read(`_ga_${GA_ID.replace('G-', '')}`)
  const sessionId =
    session
      ?.split('.')
      .slice(2)
      .join('.')
      .split('$')
      .find((part) => part.startsWith('s'))
      ?.slice(1) ?? null
  return { clientId, sessionId }
}

/**
 * Sends one GA4 event via the Measurement Protocol. `session_id` +
 * `engagement_time_msec` are required for the event to land in standard reports
 * (not only Realtime). Best-effort: no-ops when GA isn't configured or there's
 * no GA session, and never throws.
 */
export async function sendGaEvent(
  session: IGaSession | null,
  name: string,
  params: Record<string, unknown> = {},
): Promise<void> {
  if (GA_ID === '' || MP_SECRET === '' || session === null || session.clientId === '') {
    return
  }
  const body = JSON.stringify({
    client_id: session.clientId,
    consent: { ad_user_data: 'DENIED', ad_personalization: 'DENIED' },
    events: [
      {
        name,
        params: {
          ...(session.sessionId !== null ? { session_id: session.sessionId } : {}),
          engagement_time_msec: '100',
          ...params,
        },
      },
    ],
  })
  await fetch(
    `https://www.google-analytics.com/mp/collect?measurement_id=${GA_ID}&api_secret=${MP_SECRET}`,
    { method: 'POST', body },
  ).catch(() => undefined)
}
